import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

/**
 * Hook para larguras de coluna persistidas em `system_settings`
 * (uma preferência global por chave). Somente admins conseguem gravar
 * — a política RLS bloqueia demais usuários silenciosamente.
 */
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
        setWidths({ ...defaults, ...stored });
      }
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const persist = useCallback(
    (next: Record<string, number>) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(async () => {
        const { data: existing } = await supabase
          .from("system_settings")
          .select("value")
          .eq("key", "tickets_column_widths")
          .maybeSingle();
        const merged = { ...((existing?.value as any) || {}), [key]: next };
        const { error } = await supabase
          .from("system_settings")
          .upsert(
            { key: "tickets_column_widths", value: merged, description: "Larguras de colunas salvas pelo admin" },
            { onConflict: "key" },
          );
        if (error) {
          toast.error("Apenas administradores podem salvar as larguras de coluna.");
        } else {
          toast.success("Larguras salvas para todo o sistema.");
        }
      }, 600);
    },
    [key],
  );

  const setWidth = useCallback(
    (col: string, w: number) => {
      setWidths((prev) => {
        const next = { ...prev, [col]: Math.max(60, Math.round(w)) };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const setWidthLive = useCallback((col: string, w: number) => {
    setWidths((prev) => ({ ...prev, [col]: Math.max(60, Math.round(w)) }));
  }, []);

  return { widths, setWidth, setWidthLive, loaded };
}
