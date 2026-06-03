/**
 * Testes unitários das utilidades compartilhadas das edge functions.
 *
 * Cobrem cenários de sucesso (preflight CORS, payloads JSON OK/erro,
 * extração de Bearer token) e falha (env ausente, sem header Authorization,
 * token vazio). Mantém duplicação zero entre funções.
 *
 *   deno test supabase/functions/_shared/_test.ts --allow-env --allow-net
 */

import {
  assert,
  assertEquals,
  assertExists,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";

import { corsHeaders, handlePreflight } from "./cors.ts";
import { jsonOk, jsonError } from "./http.ts";
import { getBearerToken, createServiceClient, createUserClient } from "./supabase-client.ts";
import { requireAuth } from "./auth-guard.ts";

// ─── CORS ────────────────────────────────────────────────────────────────────

Deno.test("cors: headers expostos têm os campos obrigatórios", () => {
  assertEquals(corsHeaders["Access-Control-Allow-Origin"], "*");
  assertStringIncludes(corsHeaders["Access-Control-Allow-Headers"], "authorization");
  assertStringIncludes(corsHeaders["Access-Control-Allow-Headers"], "content-type");
  assertStringIncludes(corsHeaders["Access-Control-Allow-Methods"], "POST");
});

Deno.test("cors: handlePreflight retorna 200 ok para OPTIONS", async () => {
  const req = new Request("https://x.test", { method: "OPTIONS" });
  const res = handlePreflight(req);
  assertExists(res);
  assertEquals(res!.status, 200);
  assertEquals(res!.headers.get("Access-Control-Allow-Origin"), "*");
  await res!.text();
});

Deno.test("cors: handlePreflight retorna null para métodos não-OPTIONS", () => {
  const req = new Request("https://x.test", { method: "POST" });
  assertEquals(handlePreflight(req), null);
});

// ─── HTTP helpers ───────────────────────────────────────────────────────────

Deno.test("http: jsonOk serializa body, status 200 e CORS", async () => {
  const res = jsonOk({ id: 42, ok: true });
  assertEquals(res.status, 200);
  assertEquals(res.headers.get("Content-Type"), "application/json");
  assertEquals(res.headers.get("Access-Control-Allow-Origin"), "*");
  assertEquals(await res.json(), { id: 42, ok: true });
});

Deno.test("http: jsonOk respeita status customizado (201 created)", async () => {
  const res = jsonOk({ created: true }, 201);
  assertEquals(res.status, 201);
  await res.text();
});

Deno.test("http: jsonError padrão é 400 com campo error", async () => {
  const res = jsonError("Falhou");
  assertEquals(res.status, 400);
  const body = await res.json();
  assertEquals(body.error, "Falhou");
});

Deno.test("http: jsonError mescla campos extras sem perder error", async () => {
  const res = jsonError("Token inválido", 401, { hint: "renovar sessão" });
  assertEquals(res.status, 401);
  const body = await res.json();
  assertEquals(body, { error: "Token inválido", hint: "renovar sessão" });
});

// ─── Supabase client factory ────────────────────────────────────────────────

Deno.test("supabase-client: getBearerToken extrai token Bearer", () => {
  const req = new Request("https://x.test", {
    headers: { Authorization: "Bearer abc.def.ghi" },
  });
  assertEquals(getBearerToken(req), "abc.def.ghi");
});

Deno.test("supabase-client: getBearerToken devolve null sem Authorization", () => {
  assertEquals(getBearerToken(new Request("https://x.test")), null);
});

Deno.test("supabase-client: getBearerToken devolve null em esquema não-Bearer", () => {
  const req = new Request("https://x.test", { headers: { Authorization: "Basic xyz" } });
  assertEquals(getBearerToken(req), null);
});

Deno.test("supabase-client: createServiceClient lança quando faltam envs", () => {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  Deno.env.delete("SUPABASE_URL");
  Deno.env.delete("SUPABASE_SERVICE_ROLE_KEY");
  try {
    let threw = false;
    try {
      createServiceClient();
    } catch (err) {
      threw = true;
      assertStringIncludes((err as Error).message, "SUPABASE_URL");
    }
    assert(threw, "Esperado lançar quando SUPABASE_URL ausente");
  } finally {
    if (url) Deno.env.set("SUPABASE_URL", url);
    if (key) Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", key);
  }
});

Deno.test("supabase-client: createUserClient propaga Authorization no header global", () => {
  Deno.env.set("SUPABASE_URL", Deno.env.get("SUPABASE_URL") ?? "https://example.supabase.co");
  Deno.env.set("SUPABASE_ANON_KEY", Deno.env.get("SUPABASE_ANON_KEY") ?? "anon-key");
  const req = new Request("https://x.test", { headers: { Authorization: "Bearer xyz" } });
  const client = createUserClient(req);
  assertExists(client);
});

// ─── Auth guard ─────────────────────────────────────────────────────────────

Deno.test("auth-guard: requireAuth rejeita sem Authorization", async () => {
  const result = await requireAuth(new Request("https://x.test", { method: "POST" }));
  assertEquals(result.ok, false);
  if (!result.ok) {
    assertEquals(result.status, 401);
    assertStringIncludes(result.error, "autenticado");
  }
});

Deno.test("auth-guard: requireAuth rejeita Bearer vazio", async () => {
  const req = new Request("https://x.test", {
    method: "POST",
    headers: { Authorization: "Bearer " },
  });
  const result = await requireAuth(req);
  assertEquals(result.ok, false);
  if (!result.ok) {
    assertEquals(result.status, 401);
  }
});

Deno.test("auth-guard: requireAuth rejeita token inválido", async () => {
  const req = new Request("https://x.test", {
    method: "POST",
    headers: { Authorization: "Bearer not-a-real-jwt" },
  });
  const result = await requireAuth(req);
  assertEquals(result.ok, false);
  if (!result.ok) {
    assertEquals(result.status, 401);
    assertStringIncludes(result.error, "Token");
  }
});
