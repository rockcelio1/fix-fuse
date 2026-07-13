import { memo } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Badge } from "@/components/ui/badge";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { formatTicketNumber } from "@/lib/utils";

export type KanbanCardTicket = {
  id: string;
  ticket_number: number | string;
  title: string;
  status: string;
  priority: string;
  created_at: string;
  ticket_categories?: { name?: string | null } | null;
  ticket_subcategories?: { name?: string | null } | null;
  profiles?: { full_name?: string | null } | null;
};

interface Props {
  ticket: KanbanCardTicket;
  statusMap: Record<string, { label: string; color: string }>;
  stripeMap: Record<string, string>;
  priorityMap: Record<string, { label: string; color: string }>;
  style: "cozy" | "compact" | "detailed" | "vivid" | "3d";
  onOpen: (id: string) => void;
}

function KanbanCardBase({ ticket, statusMap, stripeMap, priorityMap, style, onOpen }: Props) {
  const isCompact = style === "compact";
  const isDetailed = style === "detailed";
  const is3D = style === "3d";
  const cardBase = `w-full text-left rounded-md border bg-background transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:-translate-y-0.5 hover:shadow-lg hover:border-primary/60 hover:bg-muted/40 hover:scale-[1.02] cursor-pointer ${stripeMap[ticket.status] || ""} ${isCompact ? "p-2" : "p-3"} ${is3D ? "kanban-3d-card" : ""}`;

  return (
    <HoverCard openDelay={120} closeDelay={80}>
      <HoverCardTrigger asChild>
        <button
          type="button"
          className={cardBase}
          onClick={() => onOpen(ticket.id)}
          title="Clique para abrir e dar andamento"
          aria-label={`Abrir chamado ${formatTicketNumber(ticket.ticket_number as any)}`}
          data-ticket-id={ticket.id}
          data-testid={`kanban-card-${ticket.id}`}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="font-mono text-xs font-bold">{formatTicketNumber(ticket.ticket_number as any)}</span>
            <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${priorityMap[ticket.priority]?.color || ""}`}>
              {priorityMap[ticket.priority]?.label || ticket.priority}
            </span>
          </div>
          <p className={`font-medium ${isCompact ? "text-xs line-clamp-1" : "text-sm line-clamp-2"}`}>{ticket.title}</p>
          {!isCompact && (
            <p className="text-xs text-muted-foreground mt-2">
              {ticket.ticket_categories?.name || "Não definida"}
              {ticket.ticket_subcategories?.name ? ` • ${ticket.ticket_subcategories.name}` : ""}
            </p>
          )}
          {isDetailed && (
            <p className="text-[11px] text-muted-foreground mt-1 truncate">
              Solicitante: {ticket.profiles?.full_name || "—"}
            </p>
          )}
          {!isCompact && (
            <p className="text-[11px] text-muted-foreground mt-1">
              Aberto em {format(new Date(ticket.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
            </p>
          )}
        </button>
      </HoverCardTrigger>
      <HoverCardContent side="right" align="start" className="w-80">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold">{formatTicketNumber(ticket.ticket_number as any)}</span>
            <Badge className={statusMap[ticket.status]?.color}>{statusMap[ticket.status]?.label || ticket.status}</Badge>
          </div>
          <p className="font-semibold text-sm">{ticket.title}</p>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Prioridade</span>
            <span>{priorityMap[ticket.priority]?.label || ticket.priority}</span>
            <span className="font-medium text-foreground">Categoria</span>
            <span className="truncate">{ticket.ticket_categories?.name || "—"}</span>
            <span className="font-medium text-foreground">Subcategoria</span>
            <span className="truncate">{ticket.ticket_subcategories?.name || "—"}</span>
            <span className="font-medium text-foreground">Solicitante</span>
            <span className="truncate">{ticket.profiles?.full_name || "—"}</span>
            <span className="font-medium text-foreground">Aberto</span>
            <span>{format(new Date(ticket.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}</span>
          </div>
          <p className="text-[11px] text-primary pt-1">Clique no card para abrir e dar andamento →</p>
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}

/**
 * Card memoizado do Kanban: só re-renderiza quando os campos usados na UI
 * mudam para ESTE ticket. Mudanças em outros cards da mesma coluna não
 * disparam re-render, preservando seleção e scroll.
 */
export const KanbanCard = memo(KanbanCardBase, (a, b) => {
  if (a.style !== b.style) return false;
  if (a.onOpen !== b.onOpen) return false;
  const x = a.ticket, y = b.ticket;
  return (
    x.id === y.id &&
    x.status === y.status &&
    x.priority === y.priority &&
    x.title === y.title &&
    x.created_at === y.created_at &&
    (x.ticket_categories?.name ?? null) === (y.ticket_categories?.name ?? null) &&
    (x.ticket_subcategories?.name ?? null) === (y.ticket_subcategories?.name ?? null) &&
    (x.profiles?.full_name ?? null) === (y.profiles?.full_name ?? null)
  );
});
