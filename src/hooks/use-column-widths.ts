import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

/**
 * Hook para larguras de coluna persistidas em `system_settings`
 * (uma preferência global por chave). Somente admins conseguem gravar
 * — a política RLS bloqueia demais usuários silenciosamente.
 */
const MIN_W = 80;
const MAX_W = 640;
const clamp = (w: number) => Math.max(MIN_W, Math.min(MAX_W, Math.round(w)));

export function useColumnWidths(key: string, defaults: Record<string, number>) {
  const [widths, setWidths] = useState<Record<string, number>>(defaults);
  const [loaded, setLoaded] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("system_settings")
        .select("value")
        .eq("key", "tickets_column_widths")
        .maybeSingle();
      if (cancelled) return;
      const stored = (data?.value as any)?.[key];
      if (stored && typeof stored === "object") {
        const sanitized = Object.fromEntries(
          Object.entries({ ...defaults, ...stored }).map(([k, v]) => [k, clamp(Number(v) || defaults[k])]),
        );
        setWidths(sanitized);
      }
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const persist = useCallback(
    (next: Record<string, number> | null) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(async () => {
        const { data: existing } = await supabase
          .from("system_settings")
          .select("value")
          .eq("key", "tickets_column_widths")
          .maybeSingle();
        const current = (existing?.value as any) || {};
        let merged: Record<string, any>;
        if (next === null) {
          const { [key]: _drop, ...rest } = current;
          merged = rest;
        } else {
          merged = { ...current, [key]: next };
        }
        const { error } = await supabase
          .from("system_settings")
          .upsert(
            { key: "tickets_column_widths", value: merged, description: "Larguras de colunas salvas pelo admin" },
            { onConflict: "key" },
          );
        if (error) {
          toast.error("Apenas administradores podem salvar as larguras de coluna.");
        } else {
          toast.success(next === null ? "Larguras restauradas ao padrão." : "Larguras salvas para todo o sistema.");
        }
      }, 500);
    },
    [key],
  );

  const setWidth = useCallback(
    (col: string, w: number) => {
      setWidths((prev) => {
        const next = { ...prev, [col]: clamp(w) };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const setWidthLive = useCallback((col: string, w: number) => {
    setWidths((prev) => ({ ...prev, [col]: clamp(w) }));
  }, []);

  const reset = useCallback(() => {
    setWidths(defaults);
    persist(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persist]);

  return { widths, setWidth, setWidthLive, reset, loaded, MIN_W, MAX_W };
}
