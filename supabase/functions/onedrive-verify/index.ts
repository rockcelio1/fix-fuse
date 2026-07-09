/**
 * onedrive-verify — verifica credenciais do conector OneDrive da Lovable.
 *
 * Apenas administradores podem chamar. Faz uma chamada barata ao Graph
 * (`/me/drive`) através do gateway para confirmar que a conexão está
 * funcional, retorna identidade básica e atualiza
 * `storage_integration_settings.status / last_verified_at / last_error`.
 *
 * Nunca expõe access_token nem refresh_token.
 */

import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { safeFetch } from "../_shared/http-guard.ts";

const GATEWAY = "https://connector-gateway.lovable.dev/microsoft_onedrive/v1.0";
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
const ONEDRIVE_KEY = Deno.env.get("MICROSOFT_ONEDRIVE_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const userClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: ures, error: uerr } = await userClient.auth.getUser();
    if (uerr || !ures?.user) return json({ error: "unauthorized" }, 401);

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);
    const { data: roles } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", ures.user.id);
    const isAdmin = (roles ?? []).some((r: any) => r.role === "administrador");
    if (!isAdmin) return json({ error: "forbidden" }, 403);

    if (!LOVABLE_API_KEY || !ONEDRIVE_KEY) {
      return json({ error: "connector_not_configured" }, 500);
    }

    const res = await safeFetch(`${GATEWAY}/me/drive`, {
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "X-Connection-Api-Key": ONEDRIVE_KEY,
      },
    });
    const body = await res.json().catch(() => ({}));

    const status = res.ok ? "connected" : "error";
    const lastError = res.ok ? null : `HTTP ${res.status}: ${JSON.stringify(body).slice(0, 500)}`;
    const driveId = res.ok ? body?.id ?? null : null;
    const accountLabel = res.ok ? body?.owner?.user?.displayName ?? body?.owner?.user?.email ?? null : null;

    // upsert singleton
    const { data: existing } = await admin
      .from("storage_integration_settings")
      .select("id")
      .maybeSingle();
    if (existing?.id) {
      await admin
        .from("storage_integration_settings")
        .update({
          status,
          drive_id: driveId,
          account_label: accountLabel,
          last_verified_at: new Date().toISOString(),
          last_error: lastError,
        })
        .eq("id", existing.id);
    } else {
      await admin.from("storage_integration_settings").insert({
        provider: "onedrive",
        status,
        drive_id: driveId,
        account_label: accountLabel,
        fallback_mode: "system_default",
        last_verified_at: new Date().toISOString(),
        last_error: lastError,
      });
    }

    await admin.from("storage_audit_logs").insert({
      event_type: res.ok ? "onedrive_verify_ok" : "onedrive_verify_failed",
      actor_user_id: ures.user.id,
      provider: "onedrive",
      error_code: res.ok ? null : String(res.status),
      message: res.ok ? `drive ${driveId}` : lastError,
    });

    if (!res.ok) return json({ status, error: lastError }, 502);
    return json({ status, drive_id: driveId, account_label: accountLabel });
  } catch (err: any) {
    console.error("[onedrive-verify] crash", err);
    return json({ error: err?.message ?? "internal_error" }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
