/**
 * onedrive-retry-worker — processa a fila `onedrive_upload_queue`.
 *
 * Para cada item `pending` com `next_attempt_at <= now()`:
 *  1. Baixa o binário do bucket Supabase (fallback) usando service role.
 *  2. Faz PUT no OneDrive via gateway Lovable.
 *  3. Em sucesso: atualiza `ticket_attachments` (provider=onedrive),
 *     remove arquivo do bucket, marca fila como `success`, audita.
 *  4. Em falha temporária (5xx/429/timeout): incrementa `attempts`, agenda
 *     próximo retry com backoff exponencial (2, 5, 15, 60, 240 min).
 *  5. Em falha permanente (4xx auth/path) ou estouro de tentativas:
 *     marca `failed_permanent`, audita, mantém o fallback no bucket.
 *
 * Pode ser invocado:
 *   - via pg_cron (POST sem body) — processa lote padrão.
 *   - via admin (POST { item_id }) — processa um item específico.
 */
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { safeFetch } from "../_shared/http-guard.ts";

const GATEWAY = "https://connector-gateway.lovable.dev/microsoft_onedrive/v1.0";
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
const ONEDRIVE_KEY = Deno.env.get("MICROSOFT_ONEDRIVE_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const BATCH = 10;
const BACKOFF_MIN = [2, 5, 15, 60, 240];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (!LOVABLE_API_KEY || !ONEDRIVE_KEY) {
    return json({ error: "connector_not_configured" }, 500);
  }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE);
  let itemIdFilter: string | null = null;
  try {
    if (req.body) {
      const b = await req.json().catch(() => ({}));
      itemIdFilter = b?.item_id ?? null;
    }
  } catch (_) { /* ignore */ }

  // Seleciona itens "pending" prontos
  let q = admin
    .from("onedrive_upload_queue")
    .select("*")
    .eq("status", "pending")
    .lte("next_attempt_at", new Date().toISOString())
    .order("next_attempt_at", { ascending: true })
    .limit(BATCH);
  if (itemIdFilter) q = admin.from("onedrive_upload_queue").select("*").eq("id", itemIdFilter);

  const { data: items, error: selErr } = await q;
  if (selErr) return json({ error: selErr.message }, 500);

  const results: any[] = [];
  for (const item of items ?? []) {
    const r = await processItem(admin, item);
    results.push(r);
  }

  return json({ processed: results.length, results });
});

async function processItem(admin: any, item: any) {
  const t0 = Date.now();
  // Marca processing (com guarda otimista)
  const { data: claim } = await admin
    .from("onedrive_upload_queue")
    .update({ status: "processing", updated_at: new Date().toISOString() })
    .eq("id", item.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (!claim) return { id: item.id, skipped: "not_pending" };

  try {
    // Baixa binário do bucket
    const dl = await admin.storage.from(item.bucket_name).download(item.storage_path);
    if (dl.error || !dl.data) throw new Error(`download_failed:${dl.error?.message ?? "no_data"}`);
    const blob = dl.data as Blob;
    const buf = await blob.arrayBuffer();

    const fullPath = item.target_path || item.storage_path;
    const url = `${GATEWAY}/me/drive/root:/${encodeURI(fullPath)}:/content`;
    const up = await safeFetch(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "X-Connection-Api-Key": ONEDRIVE_KEY!,
        "Content-Type": item.mime_type || "application/octet-stream",
      },
      body: buf,
    });
    const upBody: any = await up.json().catch(() => ({}));

    if (!up.ok) {
      const permanent = up.status >= 400 && up.status < 500 && up.status !== 408 && up.status !== 429;
      return await failItem(admin, item, String(up.status), JSON.stringify(upBody).slice(0, 500), permanent, t0);
    }

    // Sucesso: atualiza attachment e remove do bucket
    if (item.attachment_id) {
      await admin.from("ticket_attachments").update({
        storage_provider: "onedrive",
        storage_provider_effective: "onedrive",
        onedrive_drive_id: upBody?.parentReference?.driveId ?? null,
        onedrive_item_id: upBody?.id ?? null,
        onedrive_web_url: upBody?.webUrl ?? null,
        storage_path: fullPath,
        fallback_reason: null,
      }).eq("id", item.attachment_id);
    }
    await admin.storage.from(item.bucket_name).remove([item.storage_path]).catch(() => {});

    await admin.from("onedrive_upload_queue").update({
      status: "success",
      last_error: null,
      last_error_code: null,
      attempts: item.attempts + 1,
    }).eq("id", item.id);

    await admin.from("storage_audit_logs").insert({
      event_type: "onedrive_retry_success",
      provider: "onedrive",
      folder_path: fullPath,
      drive_item_id: upBody?.id ?? null,
      duration_ms: Date.now() - t0,
      correlation_id: item.correlation_id,
      message: `Retry #${item.attempts + 1} OK`,
    });

    return { id: item.id, status: "success" };
  } catch (err: any) {
    return await failItem(admin, item, "exception", err?.message ?? "exception", false, t0);
  }
}

async function failItem(admin: any, item: any, code: string, msg: string, permanent: boolean, t0: number) {
  const attempts = item.attempts + 1;
  const isPermanent = permanent || attempts >= item.max_attempts;
  const backoffMin = BACKOFF_MIN[Math.min(attempts - 1, BACKOFF_MIN.length - 1)];
  const next = new Date(Date.now() + backoffMin * 60_000).toISOString();

  await admin.from("onedrive_upload_queue").update({
    status: isPermanent ? "failed_permanent" : "pending",
    attempts,
    last_error: msg,
    last_error_code: code,
    next_attempt_at: next,
  }).eq("id", item.id);

  await admin.from("storage_audit_logs").insert({
    event_type: isPermanent ? "onedrive_retry_failed_permanent" : "onedrive_retry_failed",
    provider: "onedrive",
    folder_path: item.target_path,
    error_code: code,
    duration_ms: Date.now() - t0,
    correlation_id: item.correlation_id,
    message: `Retry #${attempts}: ${msg.slice(0, 400)}`,
  });

  return { id: item.id, status: isPermanent ? "failed_permanent" : "rescheduled", attempts };
}

function json(b: unknown, status = 200) {
  return new Response(JSON.stringify(b), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
