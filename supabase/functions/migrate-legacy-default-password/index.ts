// Temporary admin utility: for users with force_password_change=true whose
// current password is still the legacy default "@@@123a", reset to "@@@123Ab".
// Keeps force_password_change=true so users are forced to change on next login.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const OLD = "@@@123a";
const NEW = "@@@123Ab";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204 });

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const u = new URL(req.url);
  const limit = parseInt(u.searchParams.get("limit") ?? "200");
  const offset = parseInt(u.searchParams.get("offset") ?? "0");

  const { data: profiles, error } = await admin
    .from("profiles")
    .select("id, email")
    .eq("force_password_change", true)
    .order("email")
    .range(offset, offset + limit - 1);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  const results: any[] = [];
  for (const p of profiles ?? []) {
    if (!p.email) continue;

    // Test login with OLD password using a fresh anon client (no session persistence).
    const tester = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: signIn, error: signErr } = await tester.auth.signInWithPassword({
      email: p.email,
      password: OLD,
    });

    if (signErr || !signIn?.user) {
      results.push({ email: p.email, status: "skipped_not_legacy" });
      continue;
    }

    // Sign out the tester session immediately.
    await tester.auth.signOut();

    // Reset to NEW with admin privileges.
    const { error: updErr } = await admin.auth.admin.updateUserById(p.id, {
      password: NEW,
    });

    if (updErr) {
      results.push({ email: p.email, status: "update_failed", error: updErr.message });
      continue;
    }

    await admin.from("user_audit_logs").insert({
      user_id: p.id,
      action: "admin_legacy_password_migration",
      description: `Senha legada @@@123a substituída por @@@123Ab (force_password_change mantido).`,
    } as any);

    results.push({ email: p.email, status: "updated" });
  }

  const updated = results.filter(r => r.status === "updated").length;
  const skipped = results.filter(r => r.status === "skipped_not_legacy").length;
  const failed = results.filter(r => r.status === "update_failed").length;

  return new Response(
    JSON.stringify({ total: results.length, updated, skipped, failed, results }, null, 2),
    { headers: { "content-type": "application/json" } },
  );
});
