/**
 * onedrive-requeue-failed — admin-only. Reenfileira anexos que ficaram com
 * fallback no bucket Supabase ou itens da fila em `failed_permanent`.
 *
 * Body (opcional):
 *   { ticket_id?: string, attachment_ids?: string[], window_days?: number }
 *
 * Comportamento:
 *  - Lista ticket_attachments com fallback_reason IS NOT NULL e
 *    storage_provider != 'onedrive' nos últimos N dias.
 *  - Para cada anexo, cria (ou reativa) uma linha em onedrive_upload_queue
 *    com attempts=0 e next_attempt_at=now().
 *  - Itens já enfileirados como `pending`/`processing` são ignorados.
 *  - Retorna contagens (enqueued, skipped, ignored).
 */
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const auth = req.headers.get("Authorization") ?? "";
  const userClient = createClient(SUPABASE_URL, ANON, {
    global: { headers: { Authorization: auth } },
  });
  const { data: ures } = await userClient.auth.getUser();
  if (!ures?.user) return json({ error: "unauthorized" }, 401);

  const { data: isAdminRow } = await userClient.rpc("has_role", {
    _user_id: ures.user.id,
    _role: "administrador",
  });
  if (!isAdminRow) return json({ error: "forbidden" }, 403);

  const body = await req.json().catch(() => ({} as any));
  const windowDays = Math.min(Math.max(Number(body?.window_days ?? 30), 1), 365);
  const sinceIso = new Date(Date.now() - windowDays * 24 * 3600_000).toISOString();
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE);

  // 1) Candidatos por fallback_reason em ticket_attachments
  let q = admin
    .from("ticket_attachments")
    .select("id, ticket_id, comment_id, file_name, file_size, mime_type, storage_path, storage_provider, fallback_reason, uploader_id, created_at")
    .not("fallback_reason", "is", null)
    .neq("storage_provider", "onedrive")
    .gte("created_at", sinceIso)
    .limit(500);
  if (body?.ticket_id) q = q.eq("ticket_id", body.ticket_id);
  if (Array.isArray(body?.attachment_ids) && body.attachment_ids.length) {
    q = q.in("id", body.attachment_ids);
  }
  const { data: atts, error: attErr } = await q;
  if (attErr) return json({ error: attErr.message }, 500);

  // 2) Carrega templates de roteamento
  const { data: routes } = await admin.from("storage_feature_routes").select("*");
  const routeByFeature = new Map<string, any>();
  for (const r of routes ?? []) routeByFeature.set(r.feature_key, r);

  let enqueued = 0;
  let skipped = 0;
  let ignored = 0;

  for (const a of atts ?? []) {
    // Determina feature_key heurístico
    const featureKey = a.comment_id
      ? (a.mime_type?.startsWith("image/") ? "ticket_screenshot" : "ticket_comment_attachment")
      : "ticket_attachment";
    const route = routeByFeature.get(featureKey);
    const template = route?.folder_template ?? "Chamados/{ano}/{numero_chamado}/Outros";

    // Pega o número do chamado
    const { data: tk } = await admin
      .from("tickets")
      .select("ticket_number, created_at")
      .eq("id", a.ticket_id)
      .maybeSingle();
    const year = new Date((tk as any)?.created_at ?? a.created_at).getFullYear().toString();
    const folder = template
      .replace(/\{ano\}/g, year)
      .replace(/\{numero_chamado\}/g, String((tk as any)?.ticket_number ?? a.ticket_id))
      .replace(/\{comentario_id\}/g, String(a.comment_id ?? ""))
      .replace(/\{ticket_id\}/g, String(a.ticket_id))
      .replace(/[^\w/\-\. ]+/g, "_")
      .replace(/\/+$/g, "");
    const safe = (a.file_name || "file").replace(/[^\w.\- ]+/g, "_").slice(0, 120);
    const targetPath = `${folder}/${crypto.randomUUID()}-${safe}`;

    // Se já tem item ativo na fila para esse attachment, pula
    const { data: existing } = await admin
      .from("onedrive_upload_queue")
      .select("id, status")
      .eq("attachment_id", a.id)
      .in("status", ["pending", "processing"])
      .maybeSingle();
    if (existing) { skipped += 1; continue; }

    // Reativa falha permanente em vez de duplicar
    const { data: failed } = await admin
      .from("onedrive_upload_queue")
      .select("id")
      .eq("attachment_id", a.id)
      .eq("status", "failed_permanent")
      .maybeSingle();

    if (failed) {
      await admin.from("onedrive_upload_queue").update({
        status: "pending",
        attempts: 0,
        last_error: null,
        last_error_code: null,
        next_attempt_at: new Date().toISOString(),
        target_path: targetPath,
        folder_template: template,
      }).eq("id", failed.id);
    } else {
      await admin.from("onedrive_upload_queue").insert({
        attachment_id: a.id,
        ticket_id: a.ticket_id,
        comment_id: a.comment_id,
        feature_key: featureKey,
        folder_template: template,
        target_path: targetPath,
        file_name: a.file_name,
        file_size: a.file_size,
        mime_type: a.mime_type,
        bucket_name: "ticket-attachments",
        storage_path: a.storage_path,
        status: "pending",
        attempts: 0,
        next_attempt_at: new Date().toISOString(),
        created_by: ures.user.id,
      });
    }

    await admin.from("storage_audit_logs").insert({
      event_type: "onedrive_requeue",
      actor_user_id: ures.user.id,
      related_entity_type: a.comment_id ? "ticket_comment" : "ticket",
      related_entity_id: a.comment_id ?? a.ticket_id,
      provider: "onedrive",
      folder_path: targetPath,
      message: "Anexo reenfileirado manualmente pelo administrador",
    });

    enqueued += 1;
  }

  // 3) Reativa itens em failed_permanent que não estão atrelados a attachments listados
  const { data: orphans } = await admin
    .from("onedrive_upload_queue")
    .select("id")
    .eq("status", "failed_permanent")
    .gte("created_at", sinceIso);
  for (const o of orphans ?? []) {
    if (atts?.some((a) => a.id && o)) { /* já processado acima */ }
    await admin.from("onedrive_upload_queue").update({
      status: "pending",
      attempts: 0,
      last_error: null,
      next_attempt_at: new Date().toISOString(),
    }).eq("id", o.id);
    ignored += 1;
  }

  return json({ enqueued, skipped, requeued_failed_permanent: ignored });
});

function json(b: unknown, status = 200) {
  return new Response(JSON.stringify(b), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
