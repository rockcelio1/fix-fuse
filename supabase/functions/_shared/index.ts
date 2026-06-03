/**
 * Barrel das utilidades compartilhadas das edge functions.
 *
 *   import { corsHeaders, handlePreflight, jsonOk, jsonError,
 *            createServiceClient, createUserClient, requireAuth,
 *            createLogger } from "../_shared/index.ts";
 *
 * Deno também suporta import direto dos arquivos — use o que preferir.
 */

export { corsHeaders, handlePreflight } from "./cors.ts";
export { jsonOk, jsonError } from "./http.ts";
export { createServiceClient, createUserClient, getBearerToken } from "./supabase-client.ts";
export { createLogger, type EdgeLogger } from "./logger.ts";
export { requireAuth, type GuardResult } from "./auth-guard.ts";
