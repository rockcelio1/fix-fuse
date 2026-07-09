import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

/**
 * Hook para larguras de coluna com duas camadas:
 *   1. Padrão do SISTEMA — salvo em `system_settings` (definido por admins).
 *   2. Override do USUÁRIO — salvo em localStorage (por navegador/perfil).
 * A camada do usuário tem precedência; sem override, aplica o padrão do sistema
 * (que por sua vez cai nos defaults do código). Larguras são sempre limitadas
 * entre MIN_W e MAX_W para preservar responsividade em telas pequenas.
 */
const MIN_W = 80;
const MAX_W = 640;
const clamp = (w: number) => Math.max(MIN_W, Math.min(MAX_W, Math.round(w)));
const userKey = (k: string) => `col-widths:user:${k}`;

const sanitize = (obj: Record<string, unknown>, defaults: Record<string, number>) =>
  Object.fromEntries(
    Object.entries({ ...defaults, ...obj }).map(([k, v]) => [k, clamp(Number(v) || defaults[k])]),
  );

export function useColumnWidths(key: string, defaults: Record<string, number>) {
  const [widths, setWidths] = useState<Record<string, number>>(defaults);
  const [loaded, setLoaded] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasUserOverride = useRef(false);

  useEffect(() => {
    let cancelled = false;
    // 1. tenta override local do usuário
    try {
      const raw = localStorage.getItem(userKey(key));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          hasUserOverride.current = true;
          setWidths(sanitize(parsed, defaults));
          setLoaded(true);
          return;
        }
      }
    } catch { /* ignore */ }
    // 2. fallback para padrão do sistema
    (async () => {
      const { data } = await supabase
        .from("system_settings")
        .select("value")
        .eq("key", "tickets_column_widths")
        .maybeSingle();
      if (cancelled) return;
      const stored = (data?.value as any)?.[key];
      if (stored && typeof stored === "object") setWidths(sanitize(stored, defaults));
      setLoaded(true);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Persiste no localStorage (por usuário/navegador).
  const persistUser = useCallback((next: Record<string, number> | null) => {
    try {
      if (next === null) localStorage.removeItem(userKey(key));
      else localStorage.setItem(userKey(key), JSON.stringify(next));
      hasUserOverride.current = next !== null;
    } catch { /* quota / privacy mode */ }
  }, [key]);

  // Persiste como padrão do sistema (somente admins conseguem, RLS bloqueia demais).
  const persistSystem = useCallback((next: Record<string, number> | null) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      const { data: existing } = await supabase
        .from("system_settings").select("value").eq("key", "tickets_column_widths").maybeSingle();
      const current = (existing?.value as any) || {};
      let merged: Record<string, any>;
      if (next === null) { const { [key]: _d, ...rest } = current; merged = rest; }
      else merged = { ...current, [key]: next };
      const { error } = await supabase.from("system_settings").upsert(
        { key: "tickets_column_widths", value: merged, description: "Larguras padrão do sistema" },
        { onConflict: "key" },
      );
      if (error) toast.error("Apenas administradores podem definir o padrão do sistema.");
      else toast.success(next === null ? "Padrão do sistema restaurado." : "Padrão do sistema atualizado.");
    }, 500);
  }, [key]);

  const setWidth = useCallback((col: string, w: number) => {
    setWidths((prev) => {
      const next = { ...prev, [col]: clamp(w) };
      persistUser(next);
      return next;
    });
  }, [persistUser]);

  const setWidthLive = useCallback((col: string, w: number) => {
    setWidths((prev) => ({ ...prev, [col]: clamp(w) }));
  }, []);

  const reset = useCallback(() => {
    setWidths(defaults);
    persistUser(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persistUser]);

  const saveAsSystemDefault = useCallback(() => {
    persistSystem(widths);
  }, [persistSystem, widths]);

  return { widths, setWidth, setWidthLive, reset, saveAsSystemDefault, loaded, MIN_W, MAX_W };
}

