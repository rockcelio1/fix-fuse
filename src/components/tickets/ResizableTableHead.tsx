import { useRef } from "react";
import { TableHead } from "@/components/ui/table";
import { cn } from "@/lib/utils";

interface Props {
  columnKey: string;
  width: number;
  onResize: (col: string, w: number) => void;
  onCommit: (col: string, w: number) => void;
  canResize: boolean;
  className?: string;
  onClick?: () => void;
  children: React.ReactNode;
}

/**
 * TableHead com "handle" de redimensionamento no canto direito.
 * Somente admin (canResize=true) vê a alça; outros usuários enxergam
 * o cabeçalho normalmente com a largura persistida.
 */
export function ResizableTableHead({
  columnKey,
  width,
  onResize,
  onCommit,
  canResize,
  className,
  onClick,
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

  return (
    <TableHead
      style={{ width, minWidth: width, maxWidth: width, position: "relative" }}
      className={cn("select-none", className)}
      onClick={onClick}
    >
      <div className="truncate">{children}</div>
      {canResize && (
        <span
          role="separator"
          aria-orientation="vertical"
          onMouseDown={handleMouseDown}
          onClick={(e) => e.stopPropagation()}
          title="Arraste para redimensionar (salva para todo o sistema)"
          className="absolute top-0 right-0 h-full w-1.5 cursor-col-resize hover:bg-primary/40 active:bg-primary/60"
        />
      )}
    </TableHead>
  );
}
