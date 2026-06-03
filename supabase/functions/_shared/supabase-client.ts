/**
 * Fábrica única de clientes Supabase para edge functions.
 *
 *  - `createServiceClient()` — usa SERVICE_ROLE_KEY (bypass RLS).
 *  - `createUserClient(req)` — propaga o JWT do usuário p/ aplicar RLS.
 *
 * Centralizar aqui evita repetir `createClient(Deno.env.get(...), ...)`
 * em cada função e padroniza o uso de variáveis de ambiente.
 */

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

function requireEnv(key: string): string {
  const v = Deno.env.get(key);
  if (!v) throw new Error(`Variável de ambiente obrigatória ausente: ${key}`);
  return v;
}

export function createServiceClient(): SupabaseClient {
  return createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function createUserClient(req: Request): SupabaseClient {
  const authHeader = req.headers.get("Authorization") ?? "";
  return createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_ANON_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authHeader } },
  });
}

export function getBearerToken(req: Request): string | null {
  const h = req.headers.get("Authorization") ?? "";
  return h.startsWith("Bearer ") ? h.slice(7) : null;
}
