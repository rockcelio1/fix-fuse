/**
 * Rate limit compartilhado para edge functions (SEC-007).
 *
 * Usa a RPC `public.rate_limit_hit(bucket, key, window_seconds)` (SECURITY DEFINER)
 * para incrementar atomicamente uma janela fixa e comparar contra um teto.
 *
 * Uso típico:
 *
 *   const rl = await enforceRateLimit(req, {
 *     bucket: "send-email",
 *     userId: guard.userId,          // preferido quando autenticado
 *     limit: 30,
 *     windowSeconds: 60,
 *   });
 *   if (!rl.ok) return rl.response;  // 429 pronto para retornar
 */
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

type RateLimitOptions = {
  bucket: string;
  limit: number;
  windowSeconds: number;
  userId?: string | null;
  /** Se true (padrão) usa header X-Forwarded-For quando userId ausente. */
  fallbackToIp?: boolean;
  /** Headers CORS a incluir na resposta 429. */
  corsHeaders?: Record<string, string>;
  /** Client existente (evita recriar). Deve ter service role. */
  supabase?: SupabaseClient;
};

export type RateLimitResult =
  | { ok: true; hits: number; remaining: number }
  | { ok: false; hits: number; response: Response; retryAfter: number };

function getClientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for") ?? "";
  const first = xff.split(",")[0]?.trim();
  if (first) return first;
  return req.headers.get("x-real-ip") ?? "unknown";
}

function buildClient(existing?: SupabaseClient): SupabaseClient {
  if (existing) return existing;
  return createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );
}

export async function enforceRateLimit(
  req: Request,
  opts: RateLimitOptions,
): Promise<RateLimitResult> {
  const { bucket, limit, windowSeconds, userId, corsHeaders = {} } = opts;
  const fallbackToIp = opts.fallbackToIp !== false;

  const key = userId
    ? `user:${userId}`
    : fallbackToIp
      ? `ip:${getClientIp(req)}`
      : "anon:shared";

  const supabase = buildClient(opts.supabase);

  try {
    const { data, error } = await supabase.rpc("rate_limit_hit", {
      _bucket: bucket,
      _key: key,
      _window_seconds: windowSeconds,
    });

    if (error) {
      // Fail-open: rate limit não deve derrubar produção se o banco falhar.
      console.error(`[rate-limit] rpc error bucket=${bucket}:`, error.message);
      return { ok: true, hits: 0, remaining: limit };
    }

    const hits = typeof data === "number" ? data : Number(data ?? 0);
    if (hits > limit) {
      const retryAfter = windowSeconds;
      return {
        ok: false,
        hits,
        retryAfter,
        response: new Response(
          JSON.stringify({
            success: false,
            error: "Muitas requisições. Aguarde alguns instantes e tente novamente.",
            retry_after_seconds: retryAfter,
          }),
          {
            status: 429,
            headers: {
              ...corsHeaders,
              "Content-Type": "application/json",
              "Retry-After": String(retryAfter),
            },
          },
        ),
      };
    }

    return { ok: true, hits, remaining: Math.max(0, limit - hits) };
  } catch (err) {
    console.error(`[rate-limit] unexpected bucket=${bucket}:`, err);
    return { ok: true, hits: 0, remaining: limit };
  }
}
