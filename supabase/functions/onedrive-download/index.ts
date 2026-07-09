/**
 * onedrive-download — devolve uma URL temporária do OneDrive para o anexo
 * solicitado, depois de verificar que o usuário pode ver o chamado.
 *
 * O `@microsoft.graph.downloadUrl` retornado pelo Graph é uma URL
 * pré-autenticada de curta duração — não expõe nosso token Microsoft.
 */

import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { safeFetch } from "../_shared/http-guard.ts";

const GATEWAY = "https://connector-gateway.lovable.dev/microsoft_onedrive/v1.0";
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
const ONEDRIVE_KEY = Deno.env.get("MICROSOFT_ONEDRIVE_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const auth = req.headers.get("Authorization") ?? "";
    const userClient = createClient(SUPABASE_URL, ANON, {
      global: { headers: { Authorization: auth } },
    });
    const { data: ures, error: uerr } = await userClient.auth.getUser();
    if (uerr || !ures?.user) return json({ error: "unauthorized" }, 401);

    if (!LOVABLE_API_KEY || !ONEDRIVE_KEY) return json({ error: "connector_not_configured" }, 500);

    const url = new URL(req.url);
    const attachmentId = url.searchParams.get("attachment_id");
    if (!attachmentId) return json({ error: "bad_request" }, 400);

    // RLS do usuário decide se ele pode ler este anexo (via ticket).
    const { data: att, error: attErr } = await userClient
      .from("ticket_attachments")
      .select("id, storage_provider, onedrive_item_id, onedrive_web_url, file_name")
      .eq("id", attachmentId)
      .maybeSingle();
    if (attErr || !att) return json({ error: "not_found" }, 404);

    if ((att as any).storage_provider !== "onedrive" || !(att as any).onedrive_item_id) {
      return json({ error: "not_onedrive_attachment" }, 400);
    }

    const r = await safeFetch(
      `${GATEWAY}/me/drive/items/${(att as any).onedrive_item_id}?select=id,name,webUrl,@microsoft.graph.downloadUrl`,
      {
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "X-Connection-Api-Key": ONEDRIVE_KEY,
        },
      },
    );
    const body: any = await r.json().catch(() => ({}));

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);
    if (!r.ok) {
      await admin.from("storage_audit_logs").insert({
        event_type: "onedrive_download_failed",
        actor_user_id: ures.user.id,
        related_entity_type: "ticket_attachment",
        related_entity_id: attachmentId,
        provider: "onedrive",
        error_code: String(r.status),
        message: JSON.stringify(body).slice(0, 500),
      });
      return json({ error: "graph_failed", status: r.status }, 502);
    }

    const downloadUrl: string | null = body?.["@microsoft.graph.downloadUrl"] ?? null;
    if (!downloadUrl) return json({ error: "no_download_url" }, 502);

    await admin.from("storage_audit_logs").insert({
      event_type: "onedrive_download_ok",
      actor_user_id: ures.user.id,
      related_entity_type: "ticket_attachment",
      related_entity_id: attachmentId,
      provider: "onedrive",
    });

    return json({ url: downloadUrl, web_url: body?.webUrl ?? (att as any).onedrive_web_url ?? null });
  } catch (err: any) {
    console.error("[onedrive-download] crash", err);
    return json({ error: err?.message ?? "internal_error" }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
