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
import { Input } from "@/components/ui/input";
import { Copy, Check, Link as LinkIcon } from "lucide-react";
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
 * - Administradores / técnicos podem copiar a URL para compartilhar.
 * - Ao fechar/enviar, retorna para a página do chamado.
 */
export default function EvaluationPopupPage() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, role } = useCurrentUser();
  const [open, setOpen] = useState(true);
  const [copied, setCopied] = useState(false);

  const isStaff = role === "administrador" || role === "coordenador" || role === "tecnico";
  const shareUrl =
    typeof window !== "undefined" && ticketId
      ? `${window.location.origin}/chamados/${ticketId}/avaliar`
      : "";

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

  const close = () => {
    setOpen(false);
    setTimeout(() => {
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

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success("URL copiada!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Não foi possível copiar a URL.");
    }
  };

  const alreadyEvaluated = !!ticket?.rating;
  const canEvaluate =
    !!ticket && !alreadyEvaluated && user?.id === ticket.user_id;

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : close())}>
      <DialogContent className="max-w-lg p-0 overflow-hidden border-none bg-transparent shadow-none">
        <div className="bg-background rounded-2xl border shadow-2xl overflow-hidden">
          <DialogHeader className="px-5 pt-5 pb-2">
            <DialogTitle className="flex items-center gap-2 text-base">
              <LinkIcon className="h-4 w-4 text-primary" />
              Avaliação {ticket?.ticket_number ? formatTicketNumber(ticket.ticket_number) : ""}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {ticket?.title || "Carregando chamado..."}
            </DialogDescription>
          </DialogHeader>

          {isStaff && (
            <div className="px-5 pb-3">
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                URL desta avaliação
              </label>
              <div className="flex gap-2 mt-1">
                <Input readOnly value={shareUrl} className="text-xs font-mono h-9" />
                <Button size="sm" variant="outline" onClick={copyUrl} className="h-9">
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            </div>
          )}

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
