import { useCallback, useEffect, useMemo, useState } from "react";
import { useCurrentUser } from "@/hooks/use-current-user";

/**
 * useDashboardLayout
 *
 * Persistência simples do layout customizado do dashboard.
 * - Somente desktop (Windows/macOS/Linux, largura >= 1024, sem touch) pode redimensionar.
 * - Mobile/tablet/app permanecem responsivos e estáticos.
 * - Armazena tamanho por seção (id -> {w,h}) no localStorage por usuário.
 */
export type SectionSize = { w?: number; h?: number };
export type DashboardLayout = Record<string, SectionSize>;

const keyFor = (uid: string | null) => `dashboard-layout:${uid ?? "guest"}`;

function detectDesktop(): boolean {
  if (typeof window === "undefined") return false;
  const isTouch = window.matchMedia("(pointer: coarse)").matches;
  const isNarrow = window.innerWidth < 1024;
  if (isTouch || isNarrow) return false;
  const ua = navigator.userAgent || "";
  // Trata como "app/mobile" WebViews de Android/iOS.
  if (/Android|iPhone|iPad|iPod/i.test(ua)) return false;
  return true;
}

function readLayout(uid: string | null): DashboardLayout {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(keyFor(uid));
    return raw ? (JSON.parse(raw) as DashboardLayout) : {};
  } catch {
    return {};
  }
}

export function useDashboardLayout() {
  const { user } = useCurrentUser();
  const uid = user?.id ?? null;

  const [isDesktop, setIsDesktop] = useState(detectDesktop);
  const [saved, setSaved] = useState<DashboardLayout>(() => readLayout(uid));
  const [current, setCurrent] = useState<DashboardLayout>(saved);

  // Recarrega layout salvo quando o usuário muda.
  useEffect(() => {
    const s = readLayout(uid);
    setSaved(s);
    setCurrent(s);
  }, [uid]);

  useEffect(() => {
    const onResize = () => setIsDesktop(detectDesktop());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const setSize = useCallback((id: string, size: SectionSize) => {
    setCurrent((prev) => {
      const prevSize = prev[id] || {};
      // Evita re-render quando o tamanho é o mesmo.
      if (prevSize.w === size.w && prevSize.h === size.h) return prev;
      return { ...prev, [id]: { ...prevSize, ...size } };
    });
  }, []);

  const save = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(keyFor(uid), JSON.stringify(current));
      setSaved(current);
    } catch {
      /* noop */
    }
  }, [uid, current]);

  const reset = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(keyFor(uid));
    } catch {
      /* noop */
    }
    setSaved({});
    setCurrent({});
  }, [uid]);

  const isDirty = useMemo(
    () => JSON.stringify(saved) !== JSON.stringify(current),
    [saved, current],
  );

  const hasSaved = useMemo(() => Object.keys(saved).length > 0, [saved]);

  return { isDesktop, layout: current, savedLayout: saved, setSize, save, reset, isDirty, hasSaved };
}
