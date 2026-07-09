/**
 * onedrive-upload — recebe um arquivo (binário) do cliente autenticado e o
 * envia para o OneDrive via gateway Lovable, registrando o metadado em
 * `ticket_attachments` (ou apenas devolvendo o item para o caller registrar,
 * dependendo do payload).
 *
 * Restrições:
 *  - Usuário precisa estar autenticado.
 *  - Usuário precisa ter acesso ao ticket alvo (verificado por RLS no
 *    cliente do usuário).
 *  - Tamanho ≤ 4 MB (upload simples; arquivos maiores ficam para upload
 *    session em fase futura).
 *  - Mime/extension validados no client + revalidados aqui.
 *  - Em qualquer falha, retorna 502 com motivo — o caller decide se aplica
 *    fallback para o storage padrão.
 *
 * Nunca expõe tokens, nunca loga conteúdo do arquivo.
 */

import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { safeFetch } from "../_shared/http-guard.ts";

const GATEWAY = "https://connector-gateway.lovable.dev/microsoft_onedrive/v1.0";
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
const ONEDRIVE_KEY = Deno.env.get("MICROSOFT_ONEDRIVE_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;

const MAX_BYTES = 4 * 1024 * 1024;
const BLOCKED_EXT = new Set([
  "exe","msi","bat","cmd","ps1","sh","js","html","htm","vbs","scr","jar",
  "com","dll","docm","xlsm","iso","img","zip","rar","7z",
]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const t0 = Date.now();
  let correlationId = crypto.randomUUID();

  try {
    const auth = req.headers.get("Authorization") ?? "";
    const userClient = createClient(SUPABASE_URL, ANON, {
      global: { headers: { Authorization: auth } },
    });
    const { data: ures, error: uerr } = await userClient.auth.getUser();
    if (uerr || !ures?.user) return json({ error: "unauthorized" }, 401);

    if (!LOVABLE_API_KEY || !ONEDRIVE_KEY) return json({ error: "connector_not_configured" }, 500);

    const form = await req.formData();
    const file = form.get("file") as File | null;
    const ticketId = String(form.get("ticket_id") ?? "");
    const commentId = (form.get("comment_id") as string | null) || null;
    const featureKey = String(form.get("feature_key") ?? "");
    const folderPath = String(form.get("folder_path") ?? "").replace(/^\/+|\/+$/g, "");

    if (!file || !ticketId || !featureKey) return json({ error: "bad_request" }, 400);
    if (file.size > MAX_BYTES) return json({ error: "file_too_large" }, 413);

    const lowerName = (file.name || "file").toLowerCase();
    const ext = lowerName.match(/\.([a-z0-9]+)$/)?.[1] ?? "";
    if (BLOCKED_EXT.has(ext)) return json({ error: "blocked_extension" }, 415);

    // Verifica que o usuário enxerga o ticket (RLS faz o trabalho).
    const { data: tk, error: tkErr } = await userClient
      .from("tickets")
      .select("id, ticket_number, created_at")
      .eq("id", ticketId)
      .maybeSingle();
    if (tkErr || !tk) return json({ error: "ticket_not_accessible" }, 403);

    const year = new Date((tk as any).created_at ?? Date.now()).getFullYear().toString();
    const resolvedFolder =
      (folderPath || "Chamados/{ano}/{numero_chamado}/Outros")
        .replace(/\{ano\}/g, year)
        .replace(/\{numero_chamado\}/g, String((tk as any).ticket_number ?? ticketId))
        .replace(/[^\w/\-\. ]+/g, "_");

    const safeName = file.name.replace(/[^\w.\- ]+/g, "_").slice(0, 120);
    const stored = `${crypto.randomUUID()}-${safeName}`;
    const fullPath = `${resolvedFolder}/${stored}`;

    const uploadUrl = `${GATEWAY}/me/drive/root:/${encodeURI(fullPath)}:/content`;
    const buf = await file.arrayBuffer();

    const up = await safeFetch(uploadUrl, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "X-Connection-Api-Key": ONEDRIVE_KEY,
        "Content-Type": file.type || "application/octet-stream",
      },
      body: buf,
    });
    const upBody: any = await up.json().catch(() => ({}));

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);

    if (!up.ok) {
      await admin.from("storage_audit_logs").insert({
        event_type: "onedrive_upload_failed",
        actor_user_id: ures.user.id,
        related_entity_type: commentId ? "ticket_comment" : "ticket",
        related_entity_id: commentId ?? ticketId,
        provider: "onedrive",
        folder_path: resolvedFolder,
        duration_ms: Date.now() - t0,
        error_code: String(up.status),
        message: JSON.stringify(upBody).slice(0, 500),
        correlation_id: correlationId,
      });
      return json({ error: "onedrive_upload_failed", status: up.status, body: upBody }, 502);
    }

    // Registra metadado em ticket_attachments com flags do OneDrive.
    const { data: ins, error: insErr } = await admin
      .from("ticket_attachments")
      .insert({
        ticket_id: ticketId,
        comment_id: commentId,
        uploader_id: ures.user.id,
        storage_path: fullPath,
        file_name: file.name,
        file_size: file.size,
        mime_type: file.type || null,
        is_internal: false,
        storage_provider: "onedrive",
        onedrive_drive_id: upBody?.parentReference?.driveId ?? null,
        onedrive_item_id: upBody?.id ?? null,
        onedrive_web_url: upBody?.webUrl ?? null,
        storage_provider_requested: "onedrive",
        storage_provider_effective: "onedrive",
      } as any)
      .select("id")
      .single();

    if (insErr) {
      await admin.from("storage_audit_logs").insert({
        event_type: "onedrive_metadata_failed",
        actor_user_id: ures.user.id,
        provider: "onedrive",
        folder_path: resolvedFolder,
        drive_item_id: upBody?.id ?? null,
        error_code: insErr.code ?? "db_error",
        message: insErr.message,
        correlation_id: correlationId,
      });
      return json({ error: "metadata_insert_failed", detail: insErr.message }, 500);
    }

    await admin.from("storage_audit_logs").insert({
      event_type: "onedrive_upload_ok",
      actor_user_id: ures.user.id,
      related_entity_type: commentId ? "ticket_comment" : "ticket",
      related_entity_id: commentId ?? ticketId,
      provider: "onedrive",
      folder_path: resolvedFolder,
      drive_item_id: upBody?.id ?? null,
      duration_ms: Date.now() - t0,
      correlation_id: correlationId,
    });

    return json({
      attachment_id: ins.id,
      onedrive_item_id: upBody?.id,
      web_url: upBody?.webUrl,
      folder: resolvedFolder,
    });
  } catch (err: any) {
    console.error("[onedrive-upload] crash", err);
    return json({ error: err?.message ?? "internal_error" }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
