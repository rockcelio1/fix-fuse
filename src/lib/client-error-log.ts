import { supabase } from "@/integrations/supabase/client";

/**
 * Registra falhas de carregamento de chunk/módulo (após deploy, cache antigo,
 * queda de rede) na tabela system_logs. Fire-and-forget: nunca lança.
 */
export function logChunkLoadError(error: unknown, extra?: Record<string, any>) {
  try {
    const err = error as any;
    const message = err?.message || String(error);

    // Tenta extrair URL do chunk e hash a partir da mensagem (Vite/Chrome/Firefox).
    const urlMatch = message.match(/https?:\/\/[^\s'")]+/i);
    const chunkUrl: string | undefined = urlMatch?.[0];
    const hashMatch = chunkUrl?.match(/[-.]([A-Za-z0-9_]{6,})\.(js|mjs|css)(?:\?|$)/);
    const chunkHash: string | undefined = hashMatch?.[1];

    const payload = {
      module: "client_error",
      event_type: "chunk_load_failed",
      severity: "error",
      status: "open",
      description: message.slice(0, 500),
      context: {
        url: typeof window !== "undefined" ? window.location.href : null,
        user_agent: typeof navigator !== "undefined" ? navigator.userAgent : null,
        chunk_url: chunkUrl ?? null,
        chunk_hash: chunkHash ?? null,
        online: typeof navigator !== "undefined" ? navigator.onLine : null,
        occurred_at: new Date().toISOString(),
        ...extra,
      },
      payload: {
        name: err?.name ?? null,
        stack: (err?.stack ?? "").slice(0, 4000),
      },
    };

    // Best-effort: não bloqueia UI e não propaga erros.
    void supabase
      .from("system_logs")
      .insert(payload as any)
      .then(({ error: insErr }) => {
        if (insErr) console.warn("[client-error-log] insert falhou:", insErr.message);
      });
  } catch (e) {
    console.warn("[client-error-log] exceção ignorada:", e);
  }
}
