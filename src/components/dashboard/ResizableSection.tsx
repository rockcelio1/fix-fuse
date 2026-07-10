import { useEffect, useRef } from "react";
import type { SectionSize } from "@/hooks/use-dashboard-layout";

interface ResizableSectionProps {
  id: string;
  enabled: boolean;
  size?: SectionSize;
  onResize: (id: string, size: SectionSize) => void;
  minWidth?: number;
  minHeight?: number;
  className?: string;
  children: React.ReactNode;
}

/**
 * ResizableSection
 *
 * Envolve uma seção do dashboard e permite redimensionamento nativo (CSS resize)
 * apenas em desktop. Em mobile/tablet/app permanece estático e responsivo.
 * Persistência de tamanho fica a cargo de {@link useDashboardLayout}.
 */
export function ResizableSection({
  id,
  enabled,
  size,
  onResize,
  minWidth = 320,
  minHeight = 120,
  className,
  children,
}: ResizableSectionProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const observer = new ResizeObserver((entries) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        for (const entry of entries) {
          const box = entry.contentRect;
          onResize(id, { w: Math.round(box.width), h: Math.round(box.height) });
        }
      });
    });
    observer.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [enabled, id, onResize]);

  if (!enabled) {
    return <div className={className}>{children}</div>;
  }

  const style: React.CSSProperties = {
    resize: "both",
    overflow: "auto",
    minWidth,
    minHeight,
    maxWidth: "100%",
    width: size?.w ? `${size.w}px` : undefined,
    height: size?.h ? `${size.h}px` : undefined,
  };

  return (
    <div
      ref={ref}
      style={style}
      className={`relative border border-dashed border-transparent hover:border-primary/40 transition-colors rounded-xl ${className ?? ""}`}
      data-resizable-section={id}
      title="Arraste o canto inferior direito para redimensionar"
    >
      {children}
    </div>
  );
}
