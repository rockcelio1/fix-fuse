#!/usr/bin/env -S deno run --allow-net --allow-env --allow-read
/**
 * Smoke test do endpoint auth-v2/bulk-confirm-email.
 * Uso: deno run --allow-net --allow-env --allow-read scripts/smoke-bulk-confirm.ts
 * Valida:
 *  - preflight OPTIONS 200 + CORS completo
 *  - POST bulk-confirm-email retorna CORS + x-request-id
 *  - status code coerente (200 sucesso ou 401/403 se sem sessão admin)
 */
import "https://deno.land/std@0.224.0/dotenv/load.ts";

const SUPABASE_URL = Deno.env.get("VITE_SUPABASE_URL") ?? Deno.env.get("SUPABASE_URL");
const ANON_KEY = Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY");
const ORIGIN = Deno.env.get("SMOKE_ORIGIN") ?? "https://fix-fuse.lovable.app";

if (!SUPABASE_URL || !ANON_KEY) {
  console.error("Faltam VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY no .env");
  Deno.exit(2);
}

const ENDPOINT = `${SUPABASE_URL}/functions/v1/auth-v2`;
let failed = 0;

function check(name: string, cond: boolean, extra = "") {
  const status = cond ? "OK " : "FAIL";
  console.log(`[${status}] ${name} ${extra}`);
  if (!cond) failed++;
}

// 1) Preflight
const pre = await fetch(ENDPOINT, {
  method: "OPTIONS",
  headers: {
    Origin: ORIGIN,
    "Access-Control-Request-Method": "POST",
    "Access-Control-Request-Headers": "authorization, content-type",
  },
});
await pre.text();
check("preflight status=200", pre.status === 200, `got ${pre.status}`);
check("preflight Allow-Origin", pre.headers.get("access-control-allow-origin") === ORIGIN);
check("preflight Allow-Methods", (pre.headers.get("access-control-allow-methods") ?? "").includes("POST"));
check("preflight Allow-Headers", (pre.headers.get("access-control-allow-headers") ?? "").toLowerCase().includes("authorization"));

// 2) POST bulk-confirm-email
const post = await fetch(ENDPOINT, {
  method: "POST",
  headers: {
    Origin: ORIGIN,
    "Content-Type": "application/json",
    Authorization: `Bearer ${ANON_KEY}`,
    apikey: ANON_KEY,
  },
  body: JSON.stringify({ action: "bulk-confirm-email", userIds: [] }),
});
const body = await post.text();
const rid = post.headers.get("x-request-id");
check("post status in {200,401,403}", [200, 401, 403].includes(post.status), `got ${post.status}`);
check("post Allow-Origin present", post.headers.get("access-control-allow-origin") !== null);
check("post Allow-Methods present", post.headers.get("access-control-allow-methods") !== null);
check("post Allow-Headers present", post.headers.get("access-control-allow-headers") !== null);
check("post X-Request-Id present", !!rid, `rid=${rid}`);
console.log(`response body: ${body.slice(0, 200)}`);

console.log(failed === 0 ? "\nSMOKE OK" : `\nSMOKE FAILED (${failed})`);
Deno.exit(failed === 0 ? 0 : 1);
