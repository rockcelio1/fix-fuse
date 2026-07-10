import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { assertEquals, assert } from "https://deno.land/std@0.224.0/assert/mod.ts";

const SUPABASE_URL = Deno.env.get("VITE_SUPABASE_URL") ?? Deno.env.get("SUPABASE_URL");
const ANON_KEY = Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY");

const ENDPOINT = `${SUPABASE_URL}/functions/v1/auth-v2`;
const ALLOWED_ORIGIN = "https://fix-fuse.lovable.app";

Deno.test("auth-v2 preflight OPTIONS returns full CORS headers", async () => {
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
  assert((res.headers.get("access-control-allow-methods") ?? "").includes("POST"));
  assert((res.headers.get("access-control-allow-headers") ?? "").toLowerCase().includes("authorization"));
});

Deno.test("auth-v2 bulk-confirm-email response includes CORS headers", async () => {
  if (!SUPABASE_URL || !ANON_KEY) return;
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      Origin: ALLOWED_ORIGIN,
      "Content-Type": "application/json",
      Authorization: `Bearer ${ANON_KEY}`,
      apikey: ANON_KEY,
    },
    body: JSON.stringify({ action: "bulk-confirm-email", userIds: [] }),
  });
  const text = await res.text();
  // Sem autenticação de staff a função retorna 401/403, mas os headers CORS
  // devem estar presentes em qualquer resposta.
  assert(
    res.headers.get("access-control-allow-origin") !== null,
    `Missing Access-Control-Allow-Origin. Body=${text}`,
  );
  assert(res.headers.get("access-control-allow-headers") !== null);
  assert(res.headers.get("access-control-allow-methods") !== null);
});
