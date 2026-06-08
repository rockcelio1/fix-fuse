import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const NEW_PASSWORD = "@@@123Ab";
  const urlObj = new URL(req.url);
  const limit = parseInt(urlObj.searchParams.get("limit") || "30");
  const offset = parseInt(urlObj.searchParams.get("offset") || "0");

  const { data: targets, error } = await admin
    .from("profiles")
    .select("id, email")
    .eq("force_password_change", true)
    .order("id")
    .range(offset, offset + limit - 1);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const results: Array<{ id: string; email: string; ok: boolean; error?: string }> = [];

  for (const u of targets ?? []) {
    const { error: updErr } = await admin.auth.admin.updateUserById(u.id, {
      password: NEW_PASSWORD,
    });
    if (updErr) {
      results.push({ id: u.id, email: u.email, ok: false, error: updErr.message });
      continue;
    }
    await admin.from("user_audit_logs").insert({
      user_id: u.id,
      action: "admin_bulk_password_reset",
      description: "Senha padrão definida em massa (@@@123Ab) — usuário ainda deverá trocar no próximo login.",
    });
    results.push({ id: u.id, email: u.email, ok: true });
  }

  const ok = results.filter((r) => r.ok).length;
  return new Response(
    JSON.stringify({ total: results.length, ok, fail: results.length - ok, offset, limit, results }, null, 2),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});
