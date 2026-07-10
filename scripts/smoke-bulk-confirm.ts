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
const ADMIN_TOKEN = Deno.env.get("AUTH_V2_E2E_ADMIN_TOKEN");
const BULK_CONFIRM_ID = Deno.env.get("AUTH_V2_E2E_BULK_CONFIRM_ID") ?? "participant-5b48ce4f-691a-4e30-8009-eccc442fa7f6";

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

// 3) E2E opcional: com token admin, valida o caso real de participante/perfil sem e-mail no perfil.
if (ADMIN_TOKEN && BULK_CONFIRM_ID) {
  const e2e = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      Origin: ORIGIN,
      "Content-Type": "application/json",
      Authorization: `Bearer ${ADMIN_TOKEN}`,
      apikey: ANON_KEY,
      "x-request-id": "smoke_bulk_confirm_profile_without_email",
    },
    body: JSON.stringify({ action: "bulk-confirm-email", userIds: [BULK_CONFIRM_ID] }),
  });
  const e2eText = await e2e.text();
  let e2eJson: any = {};
  try {
    e2eJson = JSON.parse(e2eText);
  } catch (_) {
    e2eJson = { raw: e2eText };
  }
  check("e2e status=200", e2e.status === 200, `got ${e2e.status}`);
  check("e2e CORS Allow-Origin", e2e.headers.get("access-control-allow-origin") !== null);
  check("e2e X-Request-Id", !!e2e.headers.get("x-request-id"));
  check("e2e success true", e2eJson?.success === true);
  check("e2e updated 1", Number(e2eJson?.updated || 0) === 1, e2eText.slice(0, 300));
  check("e2e no legacy error", !e2eText.includes("Perfil sem e-mail cadastrado"));
}

console.log(failed === 0 ? "\nSMOKE OK" : `\nSMOKE FAILED (${failed})`);
Deno.exit(failed === 0 ? 0 : 1);
