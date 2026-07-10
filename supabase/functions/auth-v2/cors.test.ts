import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { assertEquals, assert } from "https://deno.land/std@0.224.0/assert/mod.ts";

const SUPABASE_URL = Deno.env.get("VITE_SUPABASE_URL") ?? Deno.env.get("SUPABASE_URL");
const ANON_KEY = Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY");
const ENDPOINT = `${SUPABASE_URL}/functions/v1/auth-v2`;
const ALLOWED_ORIGIN = "https://fix-fuse.lovable.app";

function assertCors(res: Response) {
  assert(res.headers.get("access-control-allow-origin") !== null, "missing Allow-Origin");
  assert(res.headers.get("access-control-allow-methods") !== null, "missing Allow-Methods");
  assert(res.headers.get("access-control-allow-headers") !== null, "missing Allow-Headers");
  assert(res.headers.get("x-request-id") !== null, "missing X-Request-Id");
}

async function post(action: string, body: Record<string, unknown> = {}) {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      Origin: ALLOWED_ORIGIN,
      "Content-Type": "application/json",
      Authorization: `Bearer ${ANON_KEY}`,
      apikey: ANON_KEY!,
    },
    body: JSON.stringify({ action, ...body }),
  });
  await res.text();
  return res;
}

Deno.test("auth-v2 preflight returns full CORS + request id", async () => {
  if (!SUPABASE_URL || !ANON_KEY) return;
  const res = await fetch(ENDPOINT, {
    method: "OPTIONS",
    headers: {
      Origin: ALLOWED_ORIGIN,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "authorization, content-type",
    },
  });
  await res.text();
  assertEquals(res.status, 200);
  assertEquals(res.headers.get("access-control-allow-origin"), ALLOWED_ORIGIN);
  assertCors(res);
});

const EMAIL_ROUTES: Array<{ action: string; body?: Record<string, unknown> }> = [
  { action: "register", body: { email: "", password: "" } },
  { action: "verify", body: { email: "x@y.z", code: "000000" } },
  { action: "resend", body: { email: "x@y.z" } },
  { action: "forgot-password", body: { email: "x@y.z" } },
  { action: "reset-password", body: { email: "x@y.z", code: "000000", newPassword: "abc" } },
  { action: "check-availability", body: { email: "x@y.z" } },
  { action: "bulk-confirm-email", body: { userIds: [] } },
  { action: "confirm-user-email", body: { userId: "" } },
  { action: "change-user-email", body: { userId: "", newEmail: "x@y.z" } },
];

for (const route of EMAIL_ROUTES) {
  Deno.test(`auth-v2 action=${route.action} response includes CORS headers`, async () => {
    if (!SUPABASE_URL || !ANON_KEY) return;
    const res = await post(route.action, route.body);
    assertCors(res);
  });
}
