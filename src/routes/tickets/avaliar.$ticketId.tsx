import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCurrentUser } from "@/hooks/use-current-user";
import { TicketEvaluationForm } from "@/components/tickets/TicketEvaluationForm";
import { formatTicketNumber } from "@/lib/utils";

/**
 * Página dedicada de avaliação exibida como pop-up (modal).
 * URL: /chamados/:ticketId/avaliar
 * - Solicitante avalia o chamado em modal focado.
 * - Ao fechar/enviar, retorna para a página do chamado.
 */
export default function EvaluationPopupPage() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  const [open, setOpen] = useState(true);

  const { data: ticket, isLoading, error } = useQuery({
    queryKey: ["ticket-evaluation-popup", ticketId],
    queryFn: async () => {
      if (!ticketId) return null;
      const { data, error } = await supabase
        .from("tickets")
        .select("id, ticket_number, title, status, user_id, rating")
        .eq("id", ticketId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!ticketId,
  });

  // Preserva scroll/estado do Kanban ou lista de origem ao voltar,
  // destacando apenas o card do chamado avaliado (via query param).
  const close = () => {
    setOpen(false);
    setTimeout(() => {
      try {
        const originRaw = sessionStorage.getItem("tickets:lastListState");
        const origin = originRaw ? JSON.parse(originRaw) : null;
        if (origin?.path) {
          const url = new URL(origin.path, window.location.origin);
          if (ticketId) url.searchParams.set("highlight", ticketId);
          navigate(url.pathname + url.search, { replace: true });
          // Restaurar scroll após transição de rota
          requestAnimationFrame(() => {
            window.scrollTo({ top: origin.scrollY ?? 0, behavior: "instant" as ScrollBehavior });
          });
          return;
        }
      } catch {
        /* ignore */
      }
      if (ticketId) navigate(`/chamados/${ticketId}`);
      else navigate("/admin/evaluations");
    }, 150);
  };

  useEffect(() => {
    if (!isLoading && ticket === null && !error) {
      toast.error("Chamado não encontrado.");
      navigate("/admin/evaluations");
    }
  }, [ticket, isLoading, error, navigate]);

  const alreadyEvaluated = !!ticket?.rating;
  const canEvaluate =
    !!ticket && !alreadyEvaluated && user?.id === ticket.user_id;

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : close())}>
      <DialogContent className="max-w-lg p-0 border-none bg-transparent shadow-none overflow-visible sm:mt-16">
        <div className="bg-background rounded-2xl border shadow-2xl overflow-visible">
          <DialogHeader className="px-5 pt-5 pb-2">
            <DialogTitle className="flex items-center gap-2 text-base">
              <Star className="h-4 w-4 text-primary" />
              Avaliação {ticket?.ticket_number ? formatTicketNumber(ticket.ticket_number) : ""}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {ticket?.title || "Carregando chamado..."}
            </DialogDescription>
          </DialogHeader>

          <div className="p-4">
            {isLoading ? (
              <div className="py-10 text-center text-sm text-muted-foreground animate-pulse">
                Carregando...
              </div>
            ) : alreadyEvaluated ? (
              <div className="py-8 text-center space-y-3">
                <p className="text-sm font-semibold">
                  Este chamado já foi avaliado.
                </p>
                <Button onClick={close} variant="outline">Fechar</Button>
              </div>
            ) : !canEvaluate ? (
              <div className="py-8 text-center space-y-3">
                <p className="text-sm text-muted-foreground">
                  Somente o solicitante do chamado pode registrar a avaliação.
                </p>
                <Button onClick={close} variant="outline">Fechar</Button>
              </div>
            ) : (
              <TicketEvaluationForm
                ticketId={ticket!.id}
                onSuccess={() => {
                  queryClient.invalidateQueries({ queryKey: ["ticket", ticket!.id] });
                  queryClient.invalidateQueries({ queryKey: ["ticket-evaluation-popup", ticket!.id] });
                  close();
                }}
              />
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

