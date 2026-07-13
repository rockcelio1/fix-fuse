import { useRef } from "react";
import { TableHead } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface Props {
  columnKey: string;
  width: number;
  onResize: (col: string, w: number) => void;
  onCommit: (col: string, w: number) => void;
  canResize: boolean;
  className?: string;
  onClick?: () => void;
  onMoveLeft?: () => void;
  onMoveRight?: () => void;
  canMoveLeft?: boolean;
  canMoveRight?: boolean;
  columnLabel?: string;
  children: React.ReactNode;
}

/**
 * TableHead com "handle" de redimensionamento e (opcional) botões de reordenar.
 * Suporta teclado: setas ← → no separador ajustam a largura em 16px; use Shift para
 * passos de 64px. Alt+← / Alt+→ no cabeçalho movem a coluna. Áreas clicáveis com
 * no mínimo 44x44px e foco visível.
 */
export function ResizableTableHead({
  columnKey,
  width,
  onResize,
  onCommit,
  canResize,
  className,
  onClick,
  onMoveLeft,
  onMoveRight,
  canMoveLeft,
  canMoveRight,
  columnLabel,
  children,
}: Props) {
  const startX = useRef(0);
  const startW = useRef(0);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    startX.current = e.clientX;
    startW.current = width;
    const onMove = (ev: MouseEvent) => {
      const delta = ev.clientX - startX.current;
      onResize(columnKey, startW.current + delta);
    };
    const onUp = (ev: MouseEvent) => {
      const delta = ev.clientX - startX.current;
      onCommit(columnKey, startW.current + delta);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const handleSeparatorKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 64 : 16;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      e.stopPropagation();
      onCommit(columnKey, width - step);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      e.stopPropagation();
      onCommit(columnKey, width + step);
    }
  };

  const handleHeaderKey = (e: React.KeyboardEvent) => {
    if (e.altKey && e.key === "ArrowLeft" && onMoveLeft && canMoveLeft) {
      e.preventDefault();
      onMoveLeft();
    } else if (e.altKey && e.key === "ArrowRight" && onMoveRight && canMoveRight) {
      e.preventDefault();
      onMoveRight();
    } else if ((e.key === "Enter" || e.key === " ") && onClick) {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <TableHead
      style={{ width, minWidth: width, maxWidth: width, position: "relative" }}
      className={cn(
        "select-none group/th p-0 align-middle",
        "focus-within:bg-muted/40",
        className,
      )}
    >
      <div className="flex items-center gap-1 pr-4 min-h-11">
        {onMoveLeft && (
          <button
            type="button"
            aria-label={`Mover coluna ${columnLabel ?? columnKey} para a esquerda`}
            className="hidden group-hover/th:inline-flex focus-visible:inline-flex items-center justify-center h-11 w-8 -my-2 rounded hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-30 disabled:cursor-not-allowed"
            onClick={(e) => { e.stopPropagation(); onMoveLeft(); }}
            disabled={!canMoveLeft}
            tabIndex={-1}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onClick}
          onKeyDown={handleHeaderKey}
          className={cn(
            "flex-1 text-left truncate min-h-11 py-2 px-2 rounded",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            onClick && "hover:bg-muted/50 cursor-pointer",
          )}
          title={columnLabel ? `${columnLabel} — Alt+← / Alt+→ para reorganizar` : undefined}
        >
          {children}
        </button>
        {onMoveRight && (
          <button
            type="button"
            aria-label={`Mover coluna ${columnLabel ?? columnKey} para a direita`}
            className="hidden group-hover/th:inline-flex focus-visible:inline-flex items-center justify-center h-11 w-8 -my-2 rounded hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-30 disabled:cursor-not-allowed"
            onClick={(e) => { e.stopPropagation(); onMoveRight(); }}
            disabled={!canMoveRight}
            tabIndex={-1}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </div>
      {canResize && (
        <span
          role="separator"
          aria-orientation="vertical"
          aria-label={`Redimensionar coluna ${columnLabel ?? columnKey}. Use as setas para ajustar.`}
          aria-valuenow={width}
          tabIndex={0}
          onMouseDown={handleMouseDown}
          onKeyDown={handleSeparatorKey}
          onClick={(e) => e.stopPropagation()}
          title="Arraste ou use ← → para redimensionar (Shift para passos maiores)"
          className="absolute top-0 right-0 h-full w-3 cursor-col-resize hover:bg-primary/40 active:bg-primary/60 focus-visible:bg-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      )}
    </TableHead>
  );
}
