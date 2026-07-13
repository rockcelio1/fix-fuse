import { useState, useMemo, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Star, CheckCircle2, XCircle, AlertCircle, RotateCcw, ArrowDown } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { motion, AnimatePresence } from "framer-motion";
import { browserNotifications } from "@/utils/browserNotifications";
import { ticketsService } from "@/services/tickets.service";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useCurrentUser } from "@/hooks/use-current-user";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface TicketEvaluationFormProps {
  ticketId: string;
  onSuccess: () => void;
}

// IMPORTANTE: estes valores devem permanecer sincronizados com o CHECK
// constraint `ticket_evaluations_classification_check` no banco de dados.
export const ALLOWED_CLASSIFICATIONS = ["pessimo", "ruim", "regular", "bom", "otimo"] as const;
export type EvaluationClassification = (typeof ALLOWED_CLASSIFICATIONS)[number];

export const classifications: ReadonlyArray<{ value: EvaluationClassification; label: string; color: string }> = [
  { value: "pessimo", label: "Péssimo", color: "#ef4444" },
  { value: "ruim", label: "Ruim", color: "#f97316" },
  { value: "regular", label: "Regular", color: "#eab308" },
  { value: "bom", label: "Bom", color: "#86c79a" },
  { value: "otimo", label: "Ótimo", color: "#5fb37a" },
];

export function ratingToClassification(rating: number): EvaluationClassification | null {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return null;
  const value = classifications[rating - 1]?.value;
  return ALLOWED_CLASSIFICATIONS.includes(value as EvaluationClassification) ? value : null;
}

const SOFT_GREEN = "#7ec495";
const SOFT_GREEN_DARK = "#5fa97a";

export function TicketEvaluationForm({ ticketId, onSuccess }: TicketEvaluationFormProps) {
  const { user } = useCurrentUser();
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [isResolved, setIsResolved] = useState<string>("sim");
  const [pendingReason, setPendingReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [showError, setShowError] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Foco/scroll direto no formulário ao abrir (via e-mail ou tela)
  const formRef = useRef<HTMLDivElement>(null);
  const firstStarRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const t = window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      firstStarRef.current?.focus({ preventScroll: true });
    }, 120);
    return () => window.clearTimeout(t);
  }, []);

  // Anima somente enquanto o usuário ainda não escolheu a nota E não enviou
  const showAttention = rating === 0 && !submitted;

  const getWordCount = (text: string) => {
    return text.trim().split(/\s+/).filter(word => word.length > 0).length;
  };

  const [confirmOpen, setConfirmOpen] = useState(false);

  const validateBeforeConfirm = (): boolean => {
    if (rating === 0) {
      toast.error("Por favor, selecione uma nota.");
      return false;
    }
    const feedbackWordCount = getWordCount(feedback);
    if (feedbackWordCount < 5) {
      setShowError(true);
      toast.error("O comentário deve conter pelo menos 5 palavras.");
      setTimeout(() => setShowError(false), 3000);
      return false;
    }
    if (isResolved === "nao") {
      const pendingWordCount = getWordCount(pendingReason);
      if (pendingWordCount < 10) {
        toast.error("O relato do que ficou pendente deve conter pelo menos 10 palavras.");
        return false;
      }
      if (pendingReason.length > 1000) {
        toast.error("O relato não pode exceder 1000 caracteres.");
        return false;
      }
    }
    return true;
  };

  const handleClickSubmit = () => {
    if (validateBeforeConfirm()) setConfirmOpen(true);
  };

  const handleSubmit = async () => {
    setConfirmOpen(false);


    setLoading(true);
    try {
      if (!user) {
        // Fallback rápido se o hook ainda não carregou, mas geralmente já está disponível
        const { data: { user: authUser } } = await supabase.auth.getUser();
        if (!authUser) throw new Error("Usuário não encontrado");
      }

      const classification = ratingToClassification(rating);
      if (!classification) {
        toast.error("Nota inválida. Selecione de 1 a 5 estrelas e tente novamente.");
        setLoading(false);
        return;
      }

      const userId = user?.id || (await supabase.auth.getUser()).data.user?.id;
      if (!userId) throw new Error("Usuário não identificado");

      // Executa upsert
      const { error } = await supabase.from("ticket_evaluations").upsert({
        ticket_id: ticketId,
        user_id: userId,
        rating,
        classification,
        feedback_text: feedback,
        is_resolved: isResolved === "sim",
        pending_reason: isResolved === "nao" ? pendingReason : null
      }, { onConflict: 'ticket_id' });

      if (error) {
        // Auditoria da falha
        supabase.from("system_audit_logs").insert({
          user_id: userId,
          action: "ticket_evaluation_save_failed",
          entity_type: "ticket_evaluation",
          entity_id: ticketId,
          details: { rating, classification, error: error.message } as any,
        }).then(() => {}, () => {});
        throw error;
      }

      // Auditoria de sucesso (autor, chamado e nota)
      supabase.from("system_audit_logs").insert({
        user_id: userId,
        action: "ticket_evaluation_saved",
        entity_type: "ticket_evaluation",
        entity_id: ticketId,
        details: { rating, classification, is_resolved: isResolved === "sim" } as any,
      }).then(() => {}, () => {});

      // Se não foi resolvido, reabrir o chamado (não bloqueia o sucesso da avaliação)
      if (isResolved === "nao") {
        ticketsService.changeStatus(ticketId, "em_atendimento").catch(err => {
          console.error("Erro ao reabrir chamado:", err);
          toast.error("A avaliação foi salva, mas houve um erro ao reabrir o chamado.");
        });
        toast.info("O chamado está sendo reaberto...");
      }

      // O e-mail da avaliação é enfileirado pelo backend após salvar a avaliação,
      // evitando duplicidade, falhas por navegador e múltiplos envios para o mesmo evento.

      // Notificar navegador (disparar e esquecer para evitar bloqueio por permissão)
      browserNotifications.notify("Avaliação Recebida", "Sua avaliação foi enviada com sucesso. Obrigado!").catch(() => {});

      setSubmitted(true);
      toast.success("Obrigado pela sua avaliação!");

      // Pequeno delay para o usuário ver o feedback antes de fechar
      setTimeout(() => {
        onSuccess();
      }, 500);
    } catch (error: any) {
      const msg = error?.message || "";
      const friendly = msg.includes("classification_check")
        ? "Não foi possível salvar essa nota. Atualize a página e tente novamente."
        : `Erro ao salvar avaliação: ${msg || "falha desconhecida"}. Verifique sua conexão e tente novamente.`;
      toast.error(friendly, { description: "Se o problema persistir, contate o suporte." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div ref={formRef} className="relative scroll-mt-24" tabIndex={-1}>
      {/* Seta grande piscando indicando onde avaliar — só quando ainda não avaliou.
          Em telas pequenas fica menor e dentro do fluxo, sem cobrir campos. */}
      {showAttention && (
        <>
          {/* Desktop/tablet: seta absoluta acima do card */}
          <div className="hidden sm:flex pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 z-20 flex-col items-center animate-bounce">
            <span className="px-4 py-1 rounded-full bg-orange-500 text-white text-sm font-black uppercase tracking-wider shadow-lg border-2 border-white">
              Avalie aqui
            </span>
            <ArrowDown
              className="text-orange-500 drop-shadow-[0_0_12px_rgba(249,115,22,0.9)]"
              size={80}
              strokeWidth={5}
            />
          </div>
          {/* Mobile: banner compacto no fluxo, não cobre o formulário */}
          <div className="sm:hidden flex justify-center mb-2 animate-bounce">
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-orange-500 text-white text-xs font-black uppercase tracking-wider shadow-md border border-white">
              Avalie aqui <ArrowDown size={16} strokeWidth={4} />
            </span>
          </div>
        </>
      )}
      <Card className={`snake-border glass-card border-2 border-primary/20 shadow-2xl overflow-hidden ${showAttention ? "animate-pulse-orange-border" : ""}`}>
        <CardHeader>
          <CardTitle className="text-center facom-text-shimmer uppercase tracking-tighter text-xl">Avalie nosso Atendimento</CardTitle>
        </CardHeader>
      <CardContent className="space-y-8 relative">
        <div className="space-y-6">
          <div className="flex justify-between items-center bg-primary/5 p-3 rounded-lg border border-primary/10">
            <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Satisfação</span>
            <span 
              className="text-sm font-black uppercase"
              style={{ color: rating > 0 ? classifications[rating - 1].color : undefined }}
            >
              {rating === 0 ? "Selecione as estrelas" : classifications[rating - 1]?.label}
            </span>
          </div>
          
          <div className="relative pt-2">
            {/* Animated Arrow */}
            {rating === 0 && (
              <div className="absolute -top-4 left-0 flex items-center gap-2 text-primary/60 font-bold text-[10px] uppercase italic animate-bounce">
                Avalie aqui <span className="text-lg">→</span>
              </div>
            )}

            <div
              role="radiogroup"
              aria-label="Nota de satisfação, 1 a 5 estrelas"
              className="flex justify-center gap-3 relative"
              onKeyDown={(e) => {
                if (e.key === "ArrowRight" || e.key === "ArrowUp") {
                  e.preventDefault();
                  setRating((r) => Math.min(5, (r || 0) + 1));
                } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
                  e.preventDefault();
                  setRating((r) => Math.max(1, (r || 1) - 1));
                } else if (/^[1-5]$/.test(e.key)) {
                  e.preventDefault();
                  setRating(Number(e.key));
                }
              }}
            >
              {[1, 2, 3, 4, 5].map((star) => (
                <motion.button
                  key={star}
                  ref={star === 1 ? firstStarRef : undefined}
                  role="radio"
                  aria-checked={rating === star}
                  aria-label={`${star} estrela${star > 1 ? "s" : ""} — ${classifications[star - 1].label}`}
                  tabIndex={rating === star || (rating === 0 && star === 1) ? 0 : -1}
                  whileHover={{ scale: 1.25 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => setRating(star)}
                  className="min-h-11 min-w-11 flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 focus-visible:ring-offset-2 focus-visible:ring-offset-background rounded relative group"
                >
                  <div className="relative">
                    <Star
                      className="h-12 w-12 transition-all duration-300"
                      style={{
                        fill: rating >= star ? classifications[star - 1].color : "transparent",
                        color: rating >= star ? classifications[star - 1].color : "#475569",
                        filter: rating >= star ? `drop-shadow(0 0 8px ${classifications[star - 1].color}44)` : 'none',
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent skew-x-[-30deg] pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                  </div>
                </motion.button>
              ))}
              <span className="sr-only" aria-live="polite">
                {rating === 0 ? "Nenhuma nota selecionada" : `Nota selecionada: ${rating} de 5, ${classifications[rating - 1].label}`}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-5 gap-1 text-center">
          {classifications.map((c, i) => (
            <div 
              key={i} 
              onClick={() => setRating(i + 1)}
              className={`text-[10px] font-bold uppercase p-2 rounded cursor-pointer transition-all duration-300 ${rating === i + 1 ? "scale-105 border-2" : "opacity-40 grayscale hover:opacity-100 hover:grayscale-0"}`}
              style={{ 
                backgroundColor: rating === i + 1 ? `${c.color}22` : 'transparent',
                borderColor: rating === i + 1 ? c.color : 'transparent',
                color: rating === i + 1 ? c.color : 'inherit'
              }}
            >
              {c.label}
            </div>
          ))}
        </div>

        <div className="space-y-4 pt-4 border-t border-primary/10">
          <Label className="text-lg font-black uppercase tracking-wide text-foreground block text-center mb-4">
            O chamado foi resolvido?
          </Label>
          <RadioGroup 
            value={isResolved} 
            onValueChange={setIsResolved}
            className="flex justify-center gap-6"
          >
            <div className="flex items-center space-x-2 bg-[#e8f5ed] px-4 py-2 rounded-lg border-2 border-white shadow-sm cursor-pointer hover:bg-[#d8efe0] transition-all">
              <RadioGroupItem value="sim" id="sim" className="border-[#5fa97a] text-[#5fa97a]" />
              <Label htmlFor="sim" className="font-black uppercase text-black cursor-pointer flex items-center gap-2 text-sm">
                <CheckCircle2 className="h-4 w-4" style={{ color: SOFT_GREEN_DARK }} /> Sim
              </Label>
            </div>
            <div className="flex items-center space-x-2 bg-red-500/10 px-4 py-2 rounded-lg border-2 border-white shadow-sm cursor-pointer hover:bg-red-500/20 transition-all">
              <RadioGroupItem value="nao" id="nao" className="border-red-500 text-red-500" />
              <Label htmlFor="nao" className="font-black uppercase text-black cursor-pointer flex items-center gap-2 text-sm">
                <XCircle className="h-4 w-4 text-red-500" /> Não
              </Label>
            </div>
          </RadioGroup>

          <AnimatePresence>
            {isResolved === "sim" && (
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex items-center justify-center gap-2 mx-auto w-fit px-5 py-2 rounded-lg border-2"
                style={{ backgroundColor: '#eaf6ee', borderColor: SOFT_GREEN_DARK }}
              >
                <CheckCircle2 className="h-5 w-5" style={{ color: SOFT_GREEN_DARK }} />
                <span
                  className="font-black uppercase tracking-tight text-lg italic"
                  style={{
                    color: '#000',
                    WebkitTextStroke: `1px ${SOFT_GREEN_DARK}`,
                  }}
                >
                  OK! RESOLVIDO
                </span>
              </motion.div>
            )}

            {isResolved === "nao" && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="space-y-3 overflow-hidden"
              >
                <div className="flex justify-between items-center px-1 pt-2">
                  <Label className="text-[10px] font-bold uppercase text-red-500 flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" /> O que ficou pendente? Favor relatar! (mín. 10 palavras)
                  </Label>
                  <span className={`text-[10px] font-bold ${getWordCount(pendingReason) >= 10 ? 'text-green-500' : 'text-red-500'}`}>
                    {getWordCount(pendingReason)}/10 palavras
                  </span>
                </div>
                <Textarea 
                  placeholder="Relate detalhadamente o que ainda não foi solucionado..." 
                  value={pendingReason}
                  onChange={(e) => setPendingReason(e.target.value)}
                  maxLength={1000}
                  className="min-h-[100px] border-red-200 focus-visible:ring-red-500"
                />
                <p className="text-[9px] text-muted-foreground text-right italic">
                  {pendingReason.length}/1000 caracteres
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="space-y-2 pt-4 border-t border-primary/10">
          <div className="flex justify-between items-center px-1">
            <span className="text-[10px] font-bold uppercase text-muted-foreground">Avalie o Técnico (mín. 5 palavras)</span>
            <span className={`text-[10px] font-bold ${getWordCount(feedback) >= 5 ? 'text-green-500' : 'text-orange-500'}`}>
              {getWordCount(feedback)}/5 palavras
            </span>
          </div>
          <Textarea 
            placeholder="Comente sobre o atendimento do técnico..." 
            value={feedback}
            onChange={(e) => {
              setFeedback(e.target.value);
              if (getWordCount(e.target.value) >= 5) setShowError(false);
            }}
            className={`min-h-[100px] transition-all duration-300 ${showError ? 'animate-pulse-red-border border-red-500 ring-red-500/20' : ''}`}
          />
        </div>

        <Button 
          className={`w-full font-bold h-14 text-lg transition-all duration-500 ${isResolved === "nao" ? "bg-red-600 hover:bg-red-700 text-white shadow-red-500/20" : "btn-3d-ai"}`} 
          onClick={handleClickSubmit} 
          disabled={loading}
        >
          {loading ? "PROCESSANDO..." : isResolved === "sim" ? (
            <span className="flex items-center gap-2">ENVIAR AVALIAÇÃO <CheckCircle2 className="h-5 w-5" /></span>
          ) : (
            <span className="flex items-center gap-2">REABRIR CHAMADO E ENVIAR <RotateCcw className="h-5 w-5" /></span>
          )}
        </Button>
      </CardContent>

      {/* Confirmação/justificativa da avaliação */}
      <Dialog open={confirmOpen} onOpenChange={(v) => !loading && setConfirmOpen(v)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar avaliação</DialogTitle>
            <DialogDescription>
              Ao confirmar, sua avaliação será registrada e todos os envolvidos
              (solicitante, técnico atribuído, comentadores e administradores) serão
              notificados por e-mail e por notificação na tela.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-md border p-3 bg-muted/40">
              <span className="font-semibold uppercase text-xs text-muted-foreground">Nota</span>
              <span
                className="font-black uppercase"
                style={{ color: rating > 0 ? classifications[rating - 1].color : undefined }}
              >
                {rating > 0 ? `${rating}/5 · ${classifications[rating - 1].label}` : "-"}
              </span>
            </div>
            <div className="rounded-md border p-3">
              <p className="text-xs font-semibold uppercase text-muted-foreground mb-1">
                Comentário / justificativa
              </p>
              <p className="whitespace-pre-wrap">{feedback}</p>
            </div>
            {isResolved === "nao" && (
              <div className="rounded-md border border-red-200 bg-red-50 p-3">
                <p className="text-xs font-semibold uppercase text-red-600 mb-1">
                  Motivo — chamado NÃO resolvido
                </p>
                <p className="whitespace-pre-wrap">{pendingReason}</p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              disabled={loading}
            >
              Revisar
            </Button>
            <Button onClick={handleSubmit} disabled={loading}>
              {loading ? "Enviando..." : "Confirmar e notificar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
    </div>
  );
}
