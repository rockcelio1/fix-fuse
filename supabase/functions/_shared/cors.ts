/**
 * Headers CORS padronizados e helper de preflight.
 *
 * Importe deste arquivo em TODA edge function pública:
 *
 *   import { corsHeaders, handlePreflight } from "../_shared/cors.ts";
 *
 *   const pre = handlePreflight(req);
 *   if (pre) return pre;
 */

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-application-name",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};

export function handlePreflight(req: Request): Response | null {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  return null;
}
