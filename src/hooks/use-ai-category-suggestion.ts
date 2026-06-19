import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type CategorySuggestion = {
  success: boolean;
  category_id: string | null;
  category_name?: string | null;
  subcategory_id: string | null;
  subcategory_name?: string | null;
  confidence: number;
  reason?: string;
  elapsed_ms?: number;
};

export type SuggestionStatus =
  | "idle"
  | "loading"
  | "success"
  | "low_confidence"
  | "error";

const MIN_CHARS = 5;
const DEBOUNCE_MS = 350;
const CONFIDENCE_THRESHOLD = 0.75;

const cache = new Map<string, CategorySuggestion>();

export function useAiCategorySuggestion(params: {
  title: string;
  description?: string;
  enabled?: boolean;
}) {
  const { title, description, enabled = true } = params;
  const [status, setStatus] = useState<SuggestionStatus>("idle");
  const [suggestion, setSuggestion] = useState<CategorySuggestion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const run = async (force = false) => {
    const t = (title || "").trim();
    if (!enabled || t.length < MIN_CHARS) return;

    const key = `${t.toLowerCase()}::${(description || "").trim().toLowerCase().slice(0, 200)}`;
    if (!force && cache.has(key)) {
      const cached = cache.get(key)!;
      setSuggestion(cached);
      setElapsedMs(cached.elapsed_ms ?? 0);
      setStatus(
        cached.success && cached.confidence >= CONFIDENCE_THRESHOLD
          ? "success"
          : "low_confidence",
      );
      return;
    }

    abortRef.current?.abort();
    const ctl = new AbortController();
    abortRef.current = ctl;

    setStatus("loading");
    setError(null);
    const t0 = performance.now();

    try {
      const { data, error: invokeErr } = await supabase.functions.invoke(
        "suggest-ticket-category",
        { body: { title: t, description: description || "" } },
      );
      if (ctl.signal.aborted) return;
      if (invokeErr) throw invokeErr;

      const result = data as CategorySuggestion;
      const roundtrip = Math.round(performance.now() - t0);
      const enriched = { ...result, elapsed_ms: result.elapsed_ms ?? roundtrip };
      cache.set(key, enriched);
      setSuggestion(enriched);
      setElapsedMs(enriched.elapsed_ms ?? roundtrip);
      if (enriched.success && enriched.confidence >= CONFIDENCE_THRESHOLD) {
        setStatus("success");
      } else {
        setStatus("low_confidence");
      }
    } catch (e: any) {
      if (ctl.signal.aborted) return;
      console.warn("[useAiCategorySuggestion] failed", e);
      setError(e?.message || "Falha ao sugerir categoria.");
      setStatus("error");
    }
  };

  useEffect(() => {
    if (!enabled) return;
    if ((title || "").trim().length < MIN_CHARS) {
      setStatus("idle");
      setSuggestion(null);
      return;
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => run(false), DEBOUNCE_MS);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, description, enabled]);

  return {
    status,
    suggestion,
    error,
    elapsedMs,
    threshold: CONFIDENCE_THRESHOLD,
    runNow: () => run(true),
    reset: () => {
      setStatus("idle");
      setSuggestion(null);
      setError(null);
      setElapsedMs(null);
    },
  };
}
