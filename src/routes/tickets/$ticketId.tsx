import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatTicketNumber } from "@/lib/utils";
import { perfFlags } from "@/lib/perf/flags";
import { patchListItemById } from "@/lib/query-cache-patch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { useLiveAutosave, clearLiveAutosave } from "@/hooks/use-live-autosave";
import { DraftStatusBadge } from "@/components/ui/draft-status";
import { 
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { 
  ArrowLeft, 
  Clock, 
  User, 
  Tag, 
  AlertCircle, 
  CheckCircle2, 
  MessageSquare,
  History,
  Send,
  MoreVertical,
  Calendar,
  MapPin,
  Laptop,
  Wrench,
  Users
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useState, useEffect, useRef } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useNotificationSystem } from "@/hooks/use-notification-system";
import { TicketEvaluationForm } from "@/components/tickets/TicketEvaluationForm";
import { browserNotifications } from "@/utils/browserNotifications";
import { RefreshCw, Star, UserPlus, Gem, Trash2, Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { canReopenTicket } from "@/utils/businessDays";
import { AttachmentComposer, type PendingAttachment, extractClipboardFiles, appendPendingAttachments } from "@/components/tickets/AttachmentComposer";
import { TicketLoadError } from "@/components/tickets/TicketLoadError";
import { uploadCommentAttachments } from "@/services/comment-attachments.service";
import { CommentAttachments } from "@/components/tickets/CommentAttachments";
import { EditRequesterDialog } from "@/components/tickets/EditRequesterDialog";
import { TicketAttachmentsList } from "@/components/tickets/TicketAttachmentsList";
import { Pencil, Phone } from "lucide-react";
import { EvaluateAttentionWrapper } from "@/components/tickets/EvaluateAttentionWrapper";




export default function TicketDetailsPage() {

const statusMap: Record<string, { label: string; color: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  novo: { label: "Novo", color: "bg-blue-500", variant: "default" },
  triagem: { label: "Triagem", color: "bg-purple-500", variant: "default" },
  atribuido: { label: "Atribuído", color: "bg-indigo-500", variant: "default" },
  em_atendimento: { label: "Em Atendimento", color: "bg-orange-500", variant: "default" },
  aguardando_solicitante: { label: "Aguardando Solicitante", color: "bg-yellow-500", variant: "default" },
  aguardando_fornecedor: { label: "Aguardando Fornecedor", color: "bg-amber-600", variant: "default" },
  resolvido: { label: "Resolvido", color: "bg-green-500", variant: "default" },
  fechado: { label: "Fechado", color: "bg-slate-500", variant: "secondary" },
  cancelado: { label: "Cancelado", color: "bg-red-500", variant: "destructive" },
};

// Tarja visual (faixa) indicando o estado atual do chamado.
// Cor padronizada do sistema (primary) para todas as tarjas de aviso.
const STATUS_BANNER_CLASS = "border-primary bg-primary/10 text-primary";
const statusBannerMap: Record<string, { label: string; className: string }> = {
  novo: { label: "Chamado aberto — aguardando triagem.", className: STATUS_BANNER_CLASS },
  triagem: { label: "Em triagem pela equipe técnica.", className: STATUS_BANNER_CLASS },
  atribuido: { label: "Chamado atribuído a um técnico.", className: STATUS_BANNER_CLASS },
  em_atendimento: { label: "Em atendimento — respondido pelo técnico.", className: STATUS_BANNER_CLASS },
  aguardando_solicitante: { label: "Aguardando retorno do solicitante.", className: STATUS_BANNER_CLASS },
  aguardando_fornecedor: { label: "Aguardando retorno do fornecedor.", className: STATUS_BANNER_CLASS },
  resolvido: { label: "Atendimento concluído — aguardando avaliação.", className: STATUS_BANNER_CLASS },
  fechado: { label: "Chamado finalizado. Somente é possível interagir após reabertura.", className: STATUS_BANNER_CLASS },
  cancelado: { label: "Chamado cancelado.", className: STATUS_BANNER_CLASS },
};

  const { ticketId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get("tab") || "comments";
  const returnTo = searchParams.get("returnTo") || "";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, role, loading: authLoading } = useCurrentUser();
  const [commentSearch, setCommentSearch] = useState("");
  const { stopAllSounds } = useNotificationSystem();
  const [comment, setComment] = useState("");
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [editRequesterOpen, setEditRequesterOpen] = useState(false);
  const [isPublishReplyOpen, setIsPublishReplyOpen] = useState(false);

  // Autosave do comentário em rascunho — por usuário, por chamado, TTL 24h.
  const commentAutosaveScope = `ticket_comment::${ticketId ?? "unknown"}`;
  const commentAutosaveUserId = user?.id ?? null;
  const commentDraftStatus = useLiveAutosave<string>(
    "body",
    comment,
    setComment,
    { userId: commentAutosaveUserId, scope: commentAutosaveScope, enabled: !!ticketId },
  );


  useEffect(() => {
    // Parar alertas sonoros ao visualizar qualquer detalhe de chamado
    if (ticketId) {
      stopAllSounds();
    }
  }, [ticketId, stopAllSounds]);

  // Auto-abertura do formulário de avaliação quando o usuário chega via
  // link de e-mail (/chamados/:id?evaluate=1 ou /tickets/:id/avaliar).
  // Aplica validações: somente o Solicitante pode avaliar, uma única vez,
  // e apenas com o chamado resolvido/fechado.
  const evaluateIntent =
    searchParams.get("evaluate") === "1" ||
    (typeof window !== "undefined" && window.location.pathname.endsWith("/avaliar"));

  useEffect(() => {
    if (!ticketId) return;

    const channel = supabase
      .channel(`ticket-${ticketId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tickets",
          filter: `id=eq.${ticketId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["ticket", ticketId!] });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "ticket_comments",
          filter: `ticket_id=eq.${ticketId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["ticket-comments", ticketId!] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [ticketId, queryClient]);


  const setTab = (newTab: string) => {
    const next = new URLSearchParams(searchParams);
    next.set("tab", newTab);
    setSearchParams(next, { replace: true });
    // Etapa 2 — atualização parcial: removida invalidação preventiva ao trocar de aba.
    // Realtime + staleTime já garantem dados frescos sem refetch desnecessário,
    // preservando rolagem e estado da aba.
  };

  // Deep link do e-mail (/chamados/:id?comment=<id>): destaca a mensagem,
  // rola até ela e coloca o foco no campo de resposta. Também marca as
  // notificações in-app relacionadas como lidas para atualizar o estado
  // visual da caixa de entrada do usuário.
  const commentTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const highlightCommentId = searchParams.get("comment");
  const markedReadRef = useRef(false);
  const auditLoggedRef = useRef(false);
  const emailSource =
    searchParams.get("from") === "email" ||
    searchParams.get("source") === "email" ||
    !!highlightCommentId;

  useEffect(() => {
    if (!ticketId || !user?.id || markedReadRef.current) return;
    markedReadRef.current = true;
    supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", user.id)
      .eq("ticket_id", ticketId)
      .eq("is_read", false)
      .then(({ error }) => {
        if (!error) {
          queryClient.invalidateQueries({ queryKey: ["notifications", user.id] });
          queryClient.invalidateQueries({ queryKey: ["notifications", "unread-count", user.id] });
        }
      });
  }, [ticketId, user?.id, queryClient]);

  // Auditoria: registra acesso via deep link do e-mail para rastrear
  // aberturas, com usuário, chamado, comment_id, origem e horário.
  useEffect(() => {
    if (!ticketId || !user?.id || !emailSource || auditLoggedRef.current) return;
    auditLoggedRef.current = true;
    supabase.from("ticket_deeplink_audit").insert({
      user_id: user.id,
      ticket_id: ticketId,
      comment_id: highlightCommentId || null,
      source: "email",
      user_agent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 500) : null,
    }).then(() => { /* falha silenciosa: auditoria não bloqueia UX */ });
  }, [ticketId, user?.id, emailSource, highlightCommentId]);

  // Rolagem automática até a mensagem referenciada no e-mail e foco no campo
  // de resposta, para o usuário responder imediatamente ao thread correto.
  const deepLinkScrolledRef = useRef<string | null>(null);
  useEffect(() => {
    if (!highlightCommentId) return;
    if (deepLinkScrolledRef.current === highlightCommentId) return;
    // Aguarda o DOM montar o comentário destacado.
    const t = window.setTimeout(() => {
      const el = document.getElementById(`comment-${highlightCommentId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        deepLinkScrolledRef.current = highlightCommentId;
      }
      commentTextareaRef.current?.focus({ preventScroll: true } as any);
    }, 150);
    return () => window.clearTimeout(t);
  }, [highlightCommentId]);


  const { data: ticket, isLoading, isError, error: ticketError } = useQuery({
    queryKey: ["ticket", ticketId!],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tickets")
        .select(`
          *,
          requester:profiles!tickets_user_id_fkey (*),
          opener:profiles!tickets_opened_by_id_fkey (*),
          technician:profiles!tickets_assigned_to_fkey (*),
          category:ticket_categories (name),
          subcategory:ticket_subcategories (name),
          department:departments (name),
          evaluation:ticket_evaluations (is_resolved, rating)
        `)
        .eq("id", ticketId!)
        .single();

      if (error) throw error;
      return data;
    },
    // Etapa 2 — cache inteligente: dados do chamado raramente mudam fora do
    // Realtime; mantém em cache 30s antes de considerar "stale".
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });

  // Paginação server-side das interações: carrega os últimos N comentários e
  // permite expandir sob demanda ("Carregar anteriores"). Evita baixar
  // conversas longas de uma vez e mantém a UI responsiva.
  const COMMENTS_PAGE_SIZE = 30;
  const [commentLimit, setCommentLimit] = useState(COMMENTS_PAGE_SIZE);

  const { data: commentsResult } = useQuery({
    queryKey: ["ticket-comments", ticketId!, commentLimit],
    queryFn: async () => {
      const { count } = await supabase
        .from("ticket_comments")
        .select("id", { count: "exact", head: true })
        .eq("ticket_id", ticketId!);
      const { data, error } = await supabase
        .from("ticket_comments")
        .select(`*, author:profiles (*)`)
        .eq("ticket_id", ticketId!)
        .order("created_at", { ascending: false })
        .limit(commentLimit);
      if (error) throw error;
      return { items: (data || []).slice().reverse(), total: count || 0 };
    },
    staleTime: 10_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
  const comments = commentsResult?.items;
  const commentsTotal = commentsResult?.total ?? 0;
  const hasMoreComments = (comments?.length ?? 0) < commentsTotal;

  // Deep link: garante que o comentário-alvo esteja carregado, mesmo que
  // esteja em uma "página" mais antiga. Ajusta o limite para cobri-lo.
  useEffect(() => {
    const highlight = searchParams.get("comment");
    if (!highlight || !ticketId || !commentsResult) return;
    if (commentsResult.items.some((c: any) => c.id === highlight)) return;
    let cancelled = false;
    (async () => {
      const { data: target } = await supabase
        .from("ticket_comments")
        .select("created_at")
        .eq("id", highlight)
        .maybeSingle();
      if (cancelled || !target?.created_at) return;
      const { count } = await supabase
        .from("ticket_comments")
        .select("id", { count: "exact", head: true })
        .eq("ticket_id", ticketId)
        .gte("created_at", target.created_at);
      const needed = Math.max((count || 0) + 5, COMMENTS_PAGE_SIZE);
      if (!cancelled && needed > commentLimit) setCommentLimit(needed);
    })();
    return () => { cancelled = true; };
  }, [ticketId, commentsResult, commentLimit, searchParams]);

  const { data: history } = useQuery({
    queryKey: ["ticket-history", ticketId!],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ticket_history")
        .select(`*, actor:profiles!ticket_history_actor_id_fkey (id, full_name, email, avatar_url)`)
        .eq("ticket_id", ticketId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    staleTime: 10_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });

  const { data: technicians } = useQuery({
    queryKey: ["technicians-list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("role", ["tecnico", "administrador"])
        .eq("is_active", true)
        .order("full_name");
      if (error) throw error;
      return data || [];
    },
  });

  useEffect(() => {
    if (!ticketId) return;
    const channel = supabase
      .channel(`ticket-history-${ticketId}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "ticket_history",
        filter: `ticket_id=eq.${ticketId}`,
      }, () => {
        queryClient.invalidateQueries({ queryKey: ["ticket-history", ticketId!] });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [ticketId, queryClient]);


  const addCommentMutation = useMutation({
    mutationFn: async (body: string) => {
      if (!user) throw new Error("Usuário não autenticado");

      // Inserir comentário com retry tolerante a falhas transitórias de rede.
      // "TypeError: Failed to fetch" geralmente indica perda momentânea de
      // conectividade, refresh de token ou bloqueio por extensão do navegador.
      const insertComment = async () => {
        return await supabase
          .from("ticket_comments")
          .insert({
            ticket_id: ticketId!,
            author_id: user.id,
            body,
          })
          .select("id")
          .single();
      };

      let inserted: { id: string } | null = null;
      let commentError: any = null;
      let lastNetworkError: any = null;

      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const result = await insertComment();
          commentError = result.error;
          if (result.data) {
            inserted = result.data as any;
            break;
          }
          if (!commentError) break;
          // erro estruturado do Postgres: não adianta tentar de novo
          break;
        } catch (networkErr: any) {
          lastNetworkError = networkErr;
          // Antes de tentar novamente, verifica se o comentário já foi gravado
          // (evita duplicidade quando a request chegou ao servidor mas a resposta se perdeu).
          try {
            const { data: existing } = await supabase
              .from("ticket_comments")
              .select("id")
              .eq("ticket_id", ticketId!)
              .eq("author_id", user.id)
              .eq("body", body)
              .order("created_at", { ascending: false })
              .limit(1)
              .maybeSingle();
            if (existing?.id) {
              inserted = { id: existing.id };
              lastNetworkError = null;
              break;
            }
          } catch {
            // ignorar; tentaremos novamente
          }
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
            continue;
          }
        }
      }

      if (!inserted) {
        const err = commentError || lastNetworkError;
        // Registrar falha no histórico (best-effort)
        supabase.from("ticket_history").insert({
          ticket_id: ticketId!,
          action: "comentario_falhou",
          actor_id: user.id,
          details: {
            message: "Falha ao adicionar comentário",
            error_code: err?.code ?? null,
            error_message: err?.message ?? String(err),
            author_id: user.id,
          },
        }).then(() => {}, () => {});

        const msg = err?.message || "";
        throw new Error(
          msg.includes("Failed to fetch")
            ? "Falha de conexão ao enviar o comentário. Verifique sua internet e tente novamente."
            : msg || "Não foi possível registrar o comentário."
        );
      }

      // Registrar sucesso no histórico (best-effort, nunca derruba o fluxo)
      try {
        await supabase.from("ticket_history").insert({
          ticket_id: ticketId!,
          action: "comentario",
          actor_id: user.id,
          details: {
            message: `Novo comentário adicionado por ${user.full_name || user.email}`,
            author_id: user.id,
            comment_id: inserted?.id ?? null,
          },
        });
      } catch (historyError) {
        console.warn("[ticket] history insert falhou:", historyError);
      }

      // Upload de anexos vinculados ao comentário (best-effort, não derruba o comentário já salvo)
      let uploadFailures: { name: string; error: string }[] = [];
      if (pendingAttachments.length > 0 && inserted) {
        try {
          const res = await uploadCommentAttachments({
            ticketId: ticketId!,
            commentId: inserted.id,
            uploaderId: user.id,
            attachments: pendingAttachments,
          });
          uploadFailures = res.failed;
        } catch (e: any) {
          uploadFailures = pendingAttachments.map((a) => ({ name: a.file.name, error: e?.message || String(e) }));
        }
      }

      return { body, uploadFailures };
    },
    // Etapa 2 — update otimista: adiciona o comentário no cache imediatamente,
    // com rollback automático em caso de falha.
    onMutate: async (body: string) => {
      if (!perfFlags.optimisticUpdates || !user) return { previous: undefined };
      const key = ["ticket-comments", ticketId!];
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<any[]>(key);
      const optimistic = {
        id: `optimistic-${Date.now()}`,
        ticket_id: ticketId!,
        author_id: user.id,
        body,
        created_at: new Date().toISOString(),
        author: {
          id: user.id,
          full_name: user.full_name,
          email: user.email,
          avatar_url: (user as any).avatar_url ?? null,
        },
        __optimistic: true,
      };
      queryClient.setQueryData<any[]>(key, (old) => [...(old ?? []), optimistic]);
      return { previous };
    },
    onSuccess: (res) => {
      // Invalidação granular: somente comentários + histórico do chamado atual.
      // O cache do próprio ticket NÃO é invalidado — comentar não muda o ticket em si.
      queryClient.invalidateQueries({ queryKey: ["ticket-comments", ticketId!] });
      queryClient.invalidateQueries({ queryKey: ["ticket-history", ticketId!] });
      setComment("");
      clearLiveAutosave(commentAutosaveScope, commentAutosaveUserId, "body");
      // Limpa pré-visualizações
      pendingAttachments.forEach((a) => a.previewUrl && URL.revokeObjectURL(a.previewUrl));
      setPendingAttachments([]);
      toast.success("Comentário adicionado");
      if (res?.uploadFailures && res.uploadFailures.length > 0) {
        res.uploadFailures.forEach((f) => toast.error(`Falha no anexo ${f.name}: ${f.error}`));
      }

      try {
        browserNotifications.notify(
          "Nova Interação",
          `Um novo comentário foi adicionado ao chamado ${formatTicketNumber(ticket?.ticket_number) || ''}.`
        );
      } catch (e) {
        // Notificação desktop é opcional; não deve afetar o fluxo.
        console.warn("[ticket] browserNotifications falhou:", e);
      }

      // O e-mail do comentário é enfileirado pelo backend depois que o comentário é salvo,
      // com destinatários deduplicados para evitar spam e envios repetidos.
    },
    onError: (err: any, _body, ctx: any) => {
      console.error("[ticket] erro ao adicionar comentário:", err);
      // Rollback do update otimista.
      if (ctx?.previous !== undefined) {
        queryClient.setQueryData(["ticket-comments", ticketId!], ctx.previous);
      }
      toast.error(err?.message || "Erro ao adicionar comentário");
    },
  });



  const handleSendComment = () => {
    const hasText = comment.trim().length > 0;
    const hasAttachments = pendingAttachments.length > 0;
    if (!hasText && !hasAttachments) return;
    if (hasText && comment.trim().length < 5) {
      toast.error("A resposta deve conter pelo menos 5 caracteres.");
      return;
    }
    setIsPublishReplyOpen(true);
  };

  const confirmPublishReply = () => {
    const hasText = comment.trim().length > 0;
    const body = hasText ? comment : "[anexos]";
    setIsPublishReplyOpen(false);
    addCommentMutation.mutate(body);
  };


  const startServiceMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Usuário não autenticado");
      const { error } = await supabase
        .from("tickets")
        .update({ 
          status: "em_atendimento", 
          assigned_to: user.id 
        })
        .eq("id", ticketId!)
      if (error) throw error;
      
      // Registrar no histórico
      await supabase.from("ticket_history").insert({
        ticket_id: ticketId!,
        action: "atendimento_iniciado",
        details: `Atendimento iniciado por ${user.full_name || user.email}`,
        actor_id: user.id
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ticket", ticketId!] });
      // Patch cirúrgico na lista/kanban para refletir a mudança sem refetch global
      patchListItemById(queryClient, ["tickets"], ticketId!, { status: "em_atendimento", assigned_to: user?.id });
      toast.success("Atendimento iniciado!");
      
      // Notificar navegador
      browserNotifications.notify("Em Atendimento", `O chamado ${formatTicketNumber(ticket?.ticket_number) || ''} começou a ser atendido.`);
      
      // E-mails de atualização são enfileirados pelo backend após a alteração do chamado.

      // Notificar o usuário
      if (ticket) {
        supabase.from("notifications").insert({
          user_id: ticket.user_id,
          title: "Seu chamado está em atendimento",
          body: `O técnico ${user?.full_name} começou a atender o chamado ${formatTicketNumber(ticket.ticket_number)}.`,
          link: `/chamados/${ticket.id}`

        }).then();
      }
    },
    onError: (error: any) => {
      toast.error("Erro ao iniciar atendimento: " + error.message);
    },
  });

  const updateProceduresMutation = useMutation({
    mutationFn: async (procs: string) => {
      const { error } = await supabase
        .from("tickets")
        .update({ atendimento_procedimentos: procs })
        .eq("id", ticketId!)
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ticket", ticketId!] });
      toast.success("Procedimentos atualizados!");
    },
  });

  const closeTicketMutation = useMutation({
    mutationFn: async (payload: {
      resolution: string;
      closureNotes: string;
      techOpinion: string;
      publishToKb: boolean;
      kbCategoryId: string | null;
      kbTitle: string;
      kbTags: string;
    }) => {
      if (!user) throw new Error("Usuário não autenticado");
      const { resolution, closureNotes, techOpinion, publishToKb, kbCategoryId, kbTitle, kbTags } = payload;

      let kbArticleId: string | null = null;

      // Optional: publish to knowledge base FIRST so we can link the ticket to it
      if (publishToKb) {
        const tagList = kbTags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);
        // Always include ticket_number and category for indexing of similar future problems
        if (ticket?.ticket_number) tagList.push(ticket.ticket_number);
        if (ticket?.category?.name) tagList.push(ticket.category.name);

        const articleContent = [
          `# ${kbTitle || ticket?.title || "Solução"}`,
          "",
          `**Origem:** Chamado ${formatTicketNumber(ticket?.ticket_number) || ""}`,
          ticket?.category?.name ? `**Categoria:** ${ticket.category.name}` : "",
          "",
          "## Problema relatado",
          ticket?.description || "",
          "",
          "## Procedimentos executados",
          procedimentos || ticket?.atendimento_procedimentos || "",
          "",
          "## Solução aplicada",
          resolution,
          "",
          "## Parecer técnico",
          techOpinion,
        ]
          .filter(Boolean)
          .join("\n");

        const { data: kb, error: kbErr } = await supabase
          .from("knowledge_articles")
          .insert({
            title: kbTitle || ticket?.title || `Solução do chamado ${formatTicketNumber(ticket?.ticket_number) || ""}`,
            content: articleContent,
            category_id: kbCategoryId || null,
            tags: Array.from(new Set(tagList)),
            is_published: true,
            status: "published",
            author_id: user.id,
            source_ticket_id: ticket?.id,
            source_ticket_number: ticket?.ticket_number,
          } as any)
          .select("id")
          .single();
        if (kbErr) throw kbErr;
        kbArticleId = kb?.id || null;
      }

      // Justificativa obrigatória pelo trigger validate_ticket_close (mínimo 10 caracteres úteis)
      const closureReason = (closureNotes?.trim() || resolution?.trim() || "").trim();
      if (closureReason.length < 10) {
        throw new Error("ticket_close_missing_justification: informe a justificativa do fechamento (mínimo 10 caracteres)");
      }

      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from("tickets")
        .update({
          // Regra do sistema: encerrar sempre marca como "fechado" (com resolução).
          status: "fechado",
          solution: resolution,
          tech_opinion: techOpinion,
          published_to_kb: publishToKb,
          kb_article_id: kbArticleId,
          resolved_at: nowIso,
          closed_at: nowIso,
          closed_by: user.id,
          closure_reason: closureReason,
          closure_notes: closureNotes,
        } as any)
        .eq("id", ticketId!);
      if (error) throw error;

      const { error: histErr } = await supabase.from("ticket_history").insert({
        ticket_id: ticketId!,
        action: "chamado_fechado",
        actor_id: user.id,
        details: {
          message: `Chamado encerrado por ${user.full_name || user.email}`,
          closure_notes: closureNotes,
          solution: resolution,
          tech_opinion: techOpinion,
          published_to_kb: publishToKb,
          kb_article_id: kbArticleId,
          closed_by: { id: user.id, name: user.full_name, email: user.email },
          closed_at: new Date().toISOString(),
        },
      });
      if (histErr) console.warn("[ticket] histórico de fechamento falhou:", histErr);

      return { resolution, closureNotes, kbArticleId };
    },
    onSuccess: ({ resolution, closureNotes, kbArticleId }) => {
      queryClient.invalidateQueries({ queryKey: ["ticket", ticketId!] });
      queryClient.invalidateQueries({ queryKey: ["ticket-history", ticketId!] });
      queryClient.invalidateQueries({ queryKey: ["knowledge_articles"] });
      toast.success(
        kbArticleId
          ? "Chamado fechado e publicado na Base de Conhecimento!"
          : "Chamado fechado com sucesso!",
      );

      browserNotifications.notify("Chamado Resolvido", `O chamado ${formatTicketNumber(ticket?.ticket_number) || ''} foi marcado como resolvido.`);

      if (ticket) {
        // Notificar via banco de dados
        supabase.from("notifications").insert({
          user_id: ticket.user_id,
          title: "Chamado Resolvido - Avaliação Necessária",
          body: `Seu chamado ${formatTicketNumber(ticket.ticket_number)} foi resolvido. Verifique a solução e realize a avaliação obrigatória.`,
          link: `/chamados/${ticket.id}`
        }).then();

        // E-mails de resolução são enfileirados pelo backend com deduplicação por evento.

        // Redireciona imediatamente para a página de avaliações após fechar
        setTimeout(() => {
          navigate("/admin/evaluations");
        }, 1500);
      }
    },
    onError: (error: any) => {
      toast.error("Erro ao fechar chamado: " + error.message);
    },
  });

  const assignTicketMutation = useMutation({
    mutationFn: async (technicianId: string) => {
      if (!user) throw new Error("Usuário não autenticado");
      const tech = technicians?.find((t: any) => t.id === technicianId);
      const { error } = await supabase
        .from("tickets")
        .update({
          assigned_to: technicianId,
          status: ticket?.status === "novo" || ticket?.status === "triagem" ? "atribuido" : ticket?.status,
        })
        .eq("id", ticketId!);
      if (error) throw error;

      await supabase.from("ticket_history").insert({
        ticket_id: ticketId!,
        action: "tecnico_atribuido",
        actor_id: user.id,
        details: {
          message: `Chamado atribuído a ${tech?.full_name || tech?.email || technicianId}`,
          technician: tech || { id: technicianId },
          assigned_by: { id: user.id, name: user.full_name },
        },
      });

      // O e-mail de atribuição é enviado pelo backend após salvar a alteração.
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ticket", ticketId!] });
      queryClient.invalidateQueries({ queryKey: ["ticket-history", ticketId!] });
      toast.success("Chamado atribuído com sucesso!");
    },
    onError: (err: any) => toast.error("Erro ao atribuir: " + err.message),
  });



  const reopenTicketMutation = useMutation({
    mutationFn: async (reason: string) => {
      const trimmed = (reason || "").trim();
      if (trimmed.length < 10) {
        throw new Error("Informe o motivo da reabertura (mínimo 10 caracteres).");
      }
      if (!canReopenTicket(ticket?.resolved_at || ticket?.closed_at)) {
        throw new Error("O prazo máximo de 5 dias úteis para reabertura expirou. Por favor, abra um novo chamado.");
      }

      // Publica comentário com o motivo → dispara e-mail ticket_comment para todos os envolvidos
      await supabase.from("ticket_comments").insert({
        ticket_id: ticketId!,
        user_id: user?.id,
        content: `🔄 Motivo da reabertura: ${trimmed}`,
      } as any);

      const { error } = await supabase
        .from("tickets")
        .update({
          status: ticket?.assigned_to ? "em_atendimento" : "novo",
          resolved_at: null,
          closed_at: null,
          // Ao reabrir, limpamos a marcação de "fechado por falta de resposta"
          // para que a avaliação só seja liberada quando o chamado for
          // efetivamente atendido e resolvido novamente.
          closed_no_response: false,
          no_response_justification: null,
        } as any)
        .eq("id", ticketId!);
      if (error) throw error;

      await supabase.from("ticket_history").insert({
        ticket_id: ticketId!,
        action: "chamado_reaberto",
        actor_id: user?.id,
        details: {
          message: `Chamado ${formatTicketNumber(ticket?.ticket_number) || ""} reaberto por ${user?.full_name || user?.email || "usuário"}`,
          reopen_reason: trimmed,
          reopened_at: new Date().toISOString(),
          previously_closed_no_response: !!(ticket as any)?.closed_no_response,
        },
      } as any);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ticket", ticketId!] });
      toast.success("Chamado reaberto. Os envolvidos serão notificados por e-mail.");
      setIsReopenDialogOpen(false);
      setReopenReason("");
      browserNotifications.notify("Chamado Reaberto", `O chamado ${formatTicketNumber(ticket?.ticket_number) || ''} foi reaberto.`);
    },
    onError: (error: any) => {
      toast.error("Erro ao reabrir chamado: " + error.message);
    },
  });

  const [resolution, setResolution] = useState("");
  const [closureNotes, setClosureNotes] = useState("");
  const [techOpinion, setTechOpinion] = useState("");
  const [publishToKb, setPublishToKb] = useState(false);
  const [kbCategoryId, setKbCategoryId] = useState<string>("");
  const [kbTitle, setKbTitle] = useState("");
  const [kbTags, setKbTags] = useState("");
  const [kbCategories, setKbCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [isCloseDialogOpen, setIsCloseDialogOpen] = useState(false);
  const [isEvaluationDialogOpen, setIsEvaluationDialogOpen] = useState(false);
  const [isReopenDialogOpen, setIsReopenDialogOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState("");

  // Quando o usuário chega pelo link "Avaliar Atendimento" do e-mail,
  // valida e abre o diálogo automaticamente, ou exibe um feedback claro.
  useEffect(() => {
    if (!evaluateIntent || !ticket || !user) return;
    const isRequester = user.id === (ticket as any).user_id;
    const isClosed = ticket.status === "fechado" || ticket.status === "resolvido";
    const alreadyEvaluated = !!(ticket as any).evaluation;

    if (!isClosed) {
      toast.info("Este chamado ainda não foi fechado. A avaliação ficará disponível após o fechamento.");
    } else if (!isRequester) {
      toast.error("Apenas o Solicitante do chamado pode avaliar o atendimento.");
    } else if (alreadyEvaluated) {
      toast.success("Este chamado já foi avaliado. Obrigado pelo seu feedback!");
    } else {
      setIsEvaluationDialogOpen(true);
    }
    // limpar query para não reabrir ao navegar
    if (searchParams.get("evaluate") === "1") {
      searchParams.delete("evaluate");
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [evaluateIntent, ticket?.id, user?.id]);

  const [isAssignDialogOpen, setIsAssignDialogOpen] = useState(false);
  const [selectedTechnician, setSelectedTechnician] = useState<string>("");
  const [procedimentos, setProcedimentos] = useState(ticket?.atendimento_procedimentos || "");
  const [isQuickCloseOpen, setIsQuickCloseOpen] = useState(false);
  const [quickCloseReason, setQuickCloseReason] = useState("");
  const [quickCloseConfirmed, setQuickCloseConfirmed] = useState(false);
  const [quickCloseNoResponse, setQuickCloseNoResponse] = useState(false);
  const [quickCloseNoResponseJustification, setQuickCloseNoResponseJustification] = useState("");
  // Controla se o solicitante poderá avaliar o atendimento após o fechamento.
  // Padrão: true (avaliação liberada). Quando desmarcado explicitamente pelo
  // atendente, o solicitante recebe aviso e a avaliação é bloqueada.
  const [quickCloseAllowRating, setQuickCloseAllowRating] = useState(true);

  // Mutation: registrar tentativa de contato ao solicitante.
  // Cria um item no histórico do chamado com action="contact_attempt"
  // para que fique claro quantas tentativas ocorreram antes de um eventual
  // fechamento por falta de resposta.
  const registerContactAttemptMutation = useMutation({
    mutationFn: async (note: string) => {
      if (!user) throw new Error("Usuário não autenticado");
      const trimmed = (note || "").trim();
      const { error } = await supabase.from("ticket_history").insert({
        ticket_id: ticketId!,
        action: "contact_attempt",
        actor_id: user.id,
        details: {
          message: trimmed
            ? `Tentativa de contato registrada por ${user.full_name || user.email}: ${trimmed}`
            : `Tentativa de contato registrada por ${user.full_name || user.email}.`,
          note: trimmed || null,
          attempted_at: new Date().toISOString(),
          attempted_by: { id: user.id, name: user.full_name, email: user.email, role },
        },
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ticket-history", ticketId!] });
      toast.success("Tentativa de contato registrada no histórico do chamado.");
    },
    onError: (err: any) => toast.error(err?.message || "Não foi possível registrar a tentativa."),
  });


  // Fechamento rápido pelo administrador / coordenador / técnico atribuído.
  // Mantém o fluxo de fechamento técnico tradicional intacto — atua somente
  // quando acionado pelo botão ao lado de "Enviar Mensagem".
  const quickCloseMutation = useMutation({
    mutationFn: async (
      input:
        | string
        | { reason: string; noResponse: boolean; noResponseJustification?: string; allowRating?: boolean },
    ) => {
      const reason = typeof input === "string" ? input : input.reason;
      const noResponseFlag = typeof input === "string" ? false : input.noResponse;
      const allowRating = typeof input === "string" ? true : input.allowRating !== false;
      const noResponseJustificationRaw =
        typeof input === "string" ? "" : (input.noResponseJustification || "");
      const noResponseJustification = noResponseJustificationRaw.trim();
      // "closed_no_response" bloqueia a avaliação do solicitante no backend.
      // Reutilizamos essa flag quando o atendente decide não liberar avaliação,
      // evitando nova coluna. A justificativa distingue os dois cenários.
      const noResponse = noResponseFlag || !allowRating;
      const effectiveJustification = noResponseFlag
        ? noResponseJustification
        : !allowRating
          ? "Avaliação do solicitante desabilitada pelo responsável no fechamento do chamado."
          : "";
      const reqId = `qc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      console.log("[quick-close] requisitado", {
        reqId,
        ticketId,
        ticketNumber: ticket?.ticket_number,
        currentStatus: ticket?.status,
        actorId: user?.id,
        actorRole: role,
        reasonLength: reason.length,
        noResponse,
        allowRating,
        noResponseJustificationLength: effectiveJustification.length,
      });
      if (!user) throw new Error("Usuário não autenticado");
      const trimmed = reason.trim();
      if (trimmed.length < 10) {
        throw new Error("Informe a justificativa do fechamento (mínimo 10 caracteres).");
      }
      if (noResponseFlag && noResponseJustification.length < 10) {
        throw new Error(
          "Informe a justificativa da falta de resposta (mínimo 10 caracteres).",
        );
      }
      const allowed =
        role === "administrador" ||
        role === "coordenador" ||
        (role === "tecnico" && ticket?.assigned_to === user.id);
      if (!allowed) {
        console.warn("[quick-close] bloqueado por autorização", { reqId, role });
        throw new Error("Você não tem permissão para fechar este chamado.");
      }

      // Conta tentativas de contato registradas para este chamado, para
      // referenciar na entrada de histórico do fechamento.
      let contactAttemptIds: string[] = [];
      if (noResponse) {
        const { data: attempts } = await supabase
          .from("ticket_history")
          .select("id")
          .eq("ticket_id", ticketId!)
          .eq("action", "contact_attempt");
        contactAttemptIds = (attempts as any[] | null)?.map((a) => a.id) || [];
      }

      console.log("[quick-close] atualizando ticket", { reqId });
      const { error: updErr } = await supabase
        .from("tickets")
        .update({
          status: "fechado",
          closure_reason: trimmed,
          closed_by: user.id,
          closed_at: new Date().toISOString(),
          closed_no_response: noResponse,
          no_response_justification: noResponse ? effectiveJustification : null,
        } as any)
        .eq("id", ticketId!);
      if (updErr) {
        console.error("[quick-close] falha ao atualizar ticket", { reqId, error: updErr });
        const msg = String(updErr.message || "");
        if (msg.includes("unauthorized_ticket_close")) {
          throw new Error("Operação bloqueada pelo servidor: seu perfil não pode fechar este chamado.");
        }
        if (msg.includes("ticket_close_missing_justification")) {
          throw new Error("O servidor exige justificativa com pelo menos 10 caracteres.");
        }
        throw updErr;
      }

      console.log("[quick-close] registrando histórico", { reqId });
      const { error: histErr } = await supabase.from("ticket_history").insert({
        ticket_id: ticketId!,
        action: "chamado_fechado",
        actor_id: user.id,
        details: {
          message: noResponse
            ? `Chamado fechado por ${user.full_name || user.email} — FALTA DE RESPOSTA do solicitante após ${contactAttemptIds.length} tentativa(s) de contato`
            : `Chamado fechado por ${user.full_name || user.email}`,
          closure_reason: trimmed,
          closure_notes: trimmed,
          closed_by: { id: user.id, name: user.full_name, email: user.email, role },
          closed_at: new Date().toISOString(),
          quick_close: true,
          closed_no_response: noResponse,
          no_response_justification: noResponse ? effectiveJustification : null,
          contact_attempts_count: noResponse ? contactAttemptIds.length : undefined,
          contact_attempts_led_to_closure: noResponse ? contactAttemptIds : undefined,
        },
      });
      if (histErr) {
        console.warn("[quick-close] histórico falhou (não bloqueante)", { reqId, error: histErr });
      }

      // Marca cada tentativa registrada como "levou ao fechamento", inserindo
      // um item de histórico de referência (não altera as originais).
      if (noResponse && contactAttemptIds.length > 0) {
        await supabase.from("ticket_history").insert(
          contactAttemptIds.map((attemptId) => ({
            ticket_id: ticketId!,
            action: "contact_attempt_led_to_closure",
            actor_id: user.id,
            details: {
              message: "Tentativa de contato considerada no fechamento por falta de resposta.",
              contact_attempt_id: attemptId,
              led_to_closure: true,
            },
          })) as any,
        );
      }

      // Também registra como comentário para aparecer junto ao fluxo de mensagens.
      const { error: cmtErr } = await supabase.from("ticket_comments").insert({
        ticket_id: ticketId!,
        author_id: user.id,
        body: noResponseFlag
          ? `🔒 Chamado fechado por FALTA DE RESPOSTA do solicitante após ${contactAttemptIds.length} tentativa(s) de contato.\nMotivo do fechamento: ${trimmed}\nJustificativa da falta de resposta: ${noResponseJustification}`
          : !allowRating
            ? `🔒 Chamado fechado. Motivo: ${trimmed}\nℹ️ Avaliação do solicitante desabilitada pelo responsável neste fechamento.`
            : `🔒 Chamado fechado. Motivo: ${trimmed}`,
      });
      if (cmtErr) {
        console.warn("[quick-close] comentário de fechamento falhou", { reqId, error: cmtErr });
      }

      console.log("[quick-close] sucesso", { reqId });
      return { reason: trimmed };
    },
    onSuccess: () => {
      // Atualização cirúrgica no cache da lista/Kanban de "Meus chamados"
      // para refletir o fechamento imediatamente sem refetch amplo.
      patchListItemById(queryClient, ["tickets"], ticketId!, {
        status: "fechado",
        closed_at: new Date().toISOString(),
        closed_no_response: quickCloseNoResponse || !quickCloseAllowRating,
      } as any);
      queryClient.invalidateQueries({ queryKey: ["ticket", ticketId!] });
      queryClient.invalidateQueries({ queryKey: ["ticket-history", ticketId!] });
      queryClient.invalidateQueries({ queryKey: ["ticket-comments", ticketId!] });
      toast.success("Chamado fechado com sucesso!");
      setIsQuickCloseOpen(false);
      setQuickCloseReason("");
      setQuickCloseConfirmed(false);
      setQuickCloseNoResponse(false);
      setQuickCloseNoResponseJustification("");
      setQuickCloseAllowRating(true);
    },
    onError: (err: any) => {
      console.error("[quick-close] erro", err);
      toast.error(err?.message || "Não foi possível fechar o chamado.");
    },
  });

  // Exclusão definitiva do chamado — restrita ao administrador.
  // A política RLS `tickets delete admin` já garante a autorização no backend;
  // aqui apenas fornecemos o fluxo de confirmação e o feedback visual.
  const [isDeleteTicketOpen, setIsDeleteTicketOpen] = useState(false);
  const deleteTicketMutation = useMutation({
    mutationFn: async () => {
      if (!ticketId) throw new Error("Chamado inválido.");
      if (role !== "administrador") {
        throw new Error("Apenas administradores podem excluir chamados.");
      }
      const { error } = await supabase.from("tickets").delete().eq("id", ticketId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Chamado excluído com sucesso.");
      queryClient.invalidateQueries({ queryKey: ["tickets"] });
      queryClient.removeQueries({ queryKey: ["ticket", ticketId!] });
      setIsDeleteTicketOpen(false);
      navigate("/chamados");
    },
    onError: (err: any) => {
      console.error("[delete-ticket] erro", err);
      toast.error(err?.message || "Não foi possível excluir o chamado.");
    },
  });




  useEffect(() => {
    if (isCloseDialogOpen && kbCategories.length === 0) {
      supabase
        .from("knowledge_categories")
        .select("id,name")
        .order("name")
        .then(({ data }) => setKbCategories((data as any[]) || []));
    }
    if (isCloseDialogOpen && !kbTitle && ticket?.title) {
      setKbTitle(`Solução: ${ticket.title}`);
    }
    if (isCloseDialogOpen && !kbTags && ticket?.category?.name) {
      setKbTags(ticket.category.name);
    }
  }, [isCloseDialogOpen, ticket?.title, ticket?.category?.name]);


  if (isLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="p-10 flex flex-col items-center justify-center gap-3 text-muted-foreground"
      >
        <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden="true" />
        <p className="text-sm font-medium">Carregando chamado…</p>
        {highlightCommentId ? (
          <p className="text-xs">Preparando a mensagem indicada no e-mail.</p>
        ) : null}
      </div>
    );
  }
  if (isError || !ticket) {
    const errCode = (ticketError as any)?.code as string | undefined;
    const errMsg = ((ticketError as any)?.message as string | undefined) ?? "";
    const notFound = errCode === "PGRST116" || (!ticket && !isError);
    const permissionDenied =
      errCode === "42501" ||
      /permission denied|not authorized|forbidden/i.test(errMsg);
    // Se a autenticação ainda está carregando, o erro provavelmente é
    // transitório — mostra retentativa automática com contagem regressiva.
    return (
      <TicketLoadError
        notFound={notFound}
        permissionDenied={permissionDenied}
        authLoading={authLoading}
        errorMessage={errMsg}
        onRetry={() => queryClient.invalidateQueries({ queryKey: ["ticket", ticketId!] })}
        onBack={() => navigate("/chamados")}
      />
    );
  }

  const isTechnician = user?.job_title === 'tecnico' || user?.job_title === 'administrador';
  const canQuickCloseTicket =
    !!ticket &&
    !(['fechado', 'resolvido', 'cancelado'] as string[]).includes(ticket.status as string) &&
    (
      role === 'administrador' ||
      role === 'coordenador' ||
      (role === 'tecnico' && ticket.assigned_to === user?.id)
    );

  return (
    <div className="space-y-6">
      {statusBannerMap[ticket.status] && (
        <div className={`rounded-md border-l-4 px-4 py-2 text-sm font-semibold ${statusBannerMap[ticket.status].className}`}>
          {statusBannerMap[ticket.status].label}
        </div>
      )}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate(returnTo.startsWith("/chamados") ? returnTo : "/chamados")}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-sm font-mono font-bold text-muted-foreground">{formatTicketNumber(ticket.ticket_number)}</span>
            <div className="flex items-center gap-2">
              <Badge variant={statusMap[ticket.status]?.variant || 'default'} className={statusMap[ticket.status]?.color}>
                {statusMap[ticket.status]?.label || ticket.status}
              </Badge>
              {ticket.status === 'fechado' && (ticket as any).solution && (
                <span
                  title="Chamado fechado com resolução técnica"
                  className="inline-flex items-center justify-center h-5 w-5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200"
                >
                  <Gem className="h-3 w-3" />
                </span>
              )}
              {ticket.evaluation && (ticket.evaluation as any).is_resolved && (
                <div className="flex items-center gap-1 bg-green-100 text-green-700 px-2 py-0.5 rounded-full text-[10px] font-black border border-green-200 animate-in fade-in zoom-in duration-500">
                  <CheckCircle2 className="h-3 w-3" /> VERIFICADO OK
                </div>
              )}
            </div>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">{ticket.title}</h1>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {user?.id === ticket.user_id && (ticket.status === 'resolvido' || ticket.status === 'fechado') && (
            <>
              <Button 
                variant="outline" 
                className={`border-blue-200 ${canReopenTicket(ticket.resolved_at || ticket.closed_at) ? 'bg-blue-50 text-blue-600 hover:bg-blue-100' : 'bg-gray-50 text-gray-400 opacity-50 cursor-not-allowed'}`}
                onClick={() => {
                  if (canReopenTicket(ticket.resolved_at || ticket.closed_at)) {
                    setReopenReason("");
                    setIsReopenDialogOpen(true);
                  } else {
                    toast.error("O prazo de 5 dias úteis expirou. Abra um novo chamado.");
                  }
                }}
                disabled={reopenTicketMutation.isPending}
                title={canReopenTicket(ticket.resolved_at || ticket.closed_at) ? "Reabrir Chamado" : "Prazo de reabertura expirado"}
              >
                <RefreshCw className={`mr-2 h-4 w-4 ${reopenTicketMutation.isPending ? 'animate-spin' : ''}`} />
                Reabrir Chamado
              </Button>
              
              {!ticket.evaluation ? (
                <Dialog open={isEvaluationDialogOpen} onOpenChange={setIsEvaluationDialogOpen}>
                  <DialogTrigger asChild>
                    <Button variant="outline" className="relative bg-yellow-50 text-yellow-600 border-yellow-200 hover:bg-yellow-100 animate-pulse-orange-border">
                      <Star className="mr-2 h-4 w-4" />
                      Avaliar Atendimento
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-md p-0 overflow-visible border-none bg-transparent">
                    <TicketEvaluationForm 
                      ticketId={ticket.id} 
                      onSuccess={() => {
                        setIsEvaluationDialogOpen(false);
                        queryClient.invalidateQueries({ queryKey: ["ticket", ticketId!] });
                      }} 
                    />
                  </DialogContent>
                </Dialog>
              ) : (
                <Button variant="outline" disabled className="bg-green-50 text-green-700 border-green-200 cursor-not-allowed">
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  Avaliação Enviada
                </Button>
              )}
            </>
          )}

          {user?.id === ticket.user_id && ticket.status !== 'fechado' && ticket.status !== 'cancelado' && ticket.status !== 'resolvido' && (
            <Button variant="outline" className="text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200">
              Cancelar Chamado
            </Button>
          )}
          {isTechnician && ticket.status !== 'em_atendimento' && ticket.status !== 'fechado' && ticket.status !== 'resolvido' && (
            <Button onClick={() => startServiceMutation.mutate()}>Começar Atendimento</Button>
          )}
          {isTechnician && (ticket.status === 'em_atendimento' || ticket.status === 'atribuido' || ticket.status === 'triagem') && (
            <Dialog open={isCloseDialogOpen} onOpenChange={setIsCloseDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="default" className="bg-green-600 hover:bg-green-700">Fechar Chamado</Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>Finalizar Chamado {formatTicketNumber(ticket.ticket_number)}</DialogTitle>
                  <DialogDescription>
                    Para concluir este atendimento, detalhe as ações realizadas e a solução aplicada.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <label className="text-sm font-bold uppercase tracking-wider opacity-70">Ações Realizadas / Procedimentos</label>

                    <Textarea
                      placeholder="Descreva o que foi feito passo a passo..."
                      value={procedimentos || ticket.atendimento_procedimentos || ""}
                      onChange={(e) => setProcedimentos(e.target.value)}
                      className="min-h-[120px] bg-muted/30"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-bold uppercase tracking-wider opacity-70">Solução Definitiva</label>
                    <Textarea
                      placeholder="Qual foi o desfecho final que resolveu o problema?"
                      value={resolution}
                      onChange={(e) => setResolution(e.target.value)}
                      className="min-h-[100px] border-green-200 focus:border-green-500 bg-green-50/10"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-bold uppercase tracking-wider text-red-600">
                      Motivo / Observações do Encerramento <span className="text-red-600">*</span>
                    </label>
                    <Textarea
                      placeholder="Informe o motivo do encerramento e observações finais (obrigatório)..."
                      value={closureNotes}
                      onChange={(e) => setClosureNotes(e.target.value)}
                      className="min-h-[90px] border-red-200 focus:border-red-500 bg-red-50/10"
                      required
                    />
                    <p className="text-xs text-muted-foreground">
                      Campo obrigatório. Será enviado ao solicitante por e-mail e registrado no histórico do chamado.
                    </p>
                  </div>

                  <div className="space-y-2 border-t pt-4">
                    <label className="text-sm font-bold uppercase tracking-wider text-primary">
                      Parecer Técnico <span className="text-red-600">*</span>
                    </label>
                    <Textarea
                      placeholder="Análise técnica do problema: causa raiz, decisões tomadas, peças trocadas, riscos remanescentes, recomendações..."
                      value={techOpinion}
                      onChange={(e) => setTechOpinion(e.target.value)}
                      className="min-h-[110px] border-primary/30 focus:border-primary bg-primary/5"
                      required
                    />
                    <p className="text-xs text-muted-foreground">
                      Obrigatório. Servirá como referência técnica e, opcionalmente, alimenta a Base de Conhecimento.
                    </p>
                  </div>

                  <div className="space-y-3 border-t pt-4 bg-muted/20 -mx-6 px-6 py-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <label className="text-sm font-bold uppercase tracking-wider">Publicar na Base de Conhecimento</label>
                        <p className="text-xs text-muted-foreground">
                          Cria um artigo indexado por categoria e tags para resolver problemas idênticos no futuro.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={publishToKb}
                        onChange={(e) => setPublishToKb(e.target.checked)}
                        className="h-5 w-5 accent-primary"
                      />
                    </div>
                    {publishToKb && (
                      <div className="space-y-3 pt-2">
                        <div>
                          <label className="text-xs font-bold uppercase opacity-70">Título do artigo</label>
                          <Textarea
                            value={kbTitle}
                            onChange={(e) => setKbTitle(e.target.value)}
                            className="min-h-[40px] mt-1"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-bold uppercase opacity-70">Categoria</label>
                          <Select value={kbCategoryId} onValueChange={setKbCategoryId}>
                            <SelectTrigger className="mt-1">
                              <SelectValue placeholder="Selecione uma categoria" />
                            </SelectTrigger>
                            <SelectContent>
                              {kbCategories.map((c) => (
                                <SelectItem key={c.id} value={c.id}>
                                  {c.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <label className="text-xs font-bold uppercase opacity-70">
                            Tags / Palavras-chave (separadas por vírgula)
                          </label>
                          <Textarea
                            placeholder="ex: impressora, lentidão, rede, login..."
                            value={kbTags}
                            onChange={(e) => setKbTags(e.target.value)}
                            className="min-h-[40px] mt-1"
                          />
                          <p className="text-[10px] text-muted-foreground mt-1">
                            O número do chamado e a categoria serão adicionados automaticamente ao índice.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsCloseDialogOpen(false)}>Cancelar</Button>
                  <Button
                    className="bg-green-600 hover:bg-green-700"
                    disabled={
                      !resolution.trim() ||
                      !procedimentos.trim() ||
                      !closureNotes.trim() ||
                      !techOpinion.trim() ||
                      (publishToKb && !kbCategoryId) ||
                      closeTicketMutation.isPending
                    }
                    onClick={async () => {
                      await updateProceduresMutation.mutateAsync(procedimentos);
                      closeTicketMutation.mutate({
                        resolution,
                        closureNotes,
                        techOpinion,
                        publishToKb,
                        kbCategoryId: publishToKb ? kbCategoryId : null,
                        kbTitle,
                        kbTags,
                      });
                      setIsCloseDialogOpen(false);
                    }}
                  >
                    Confirmar Encerramento
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>


      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-primary" />
                Descrição da Solicitação
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="bg-muted/30 p-4 rounded-lg whitespace-pre-wrap text-sm leading-relaxed">
                {ticket.description}
              </div>

              {isTechnician && (ticket.status === 'em_atendimento' || ticket.status === 'atribuido' || ticket.status === 'triagem') && (
                <div className="flex justify-end">
                  <Button
                    variant="default"
                    className="bg-green-600 hover:bg-green-700"
                    onClick={() => setIsCloseDialogOpen(true)}
                  >
                    <CheckCircle2 className="mr-2 h-4 w-4" />
                    Fechar Chamado
                  </Button>
                </div>
              )}

              {ticket.tried_solutions && (
                <div className="mt-4">
                  <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    O que já foi tentado:
                  </h4>
                  <p className="text-sm text-muted-foreground bg-green-50/50 p-3 rounded border border-green-100 italic">
                    {ticket.tried_solutions}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <TicketAttachmentsList ticketId={ticket.id} includeInternal={isTechnician} />



          {isTechnician && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2 text-orange-500">
                  <Wrench className="h-5 w-5" />
                  Procedimentos de Atendimento
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Textarea 
                  placeholder="Descreva aqui os procedimentos tomados para este chamado..." 
                  value={procedimentos || ticket.atendimento_procedimentos || ""}
                  onChange={(e) => setProcedimentos(e.target.value)}
                  className="min-h-[150px] bg-blue-50/10 border-none focus:ring-0"
                />
                <Button 
                  className="w-full bg-orange-600 hover:bg-orange-700 text-white"
                  onClick={() => updateProceduresMutation.mutate(procedimentos)}
                  disabled={updateProceduresMutation.isPending}
                >
                  Atualizar Andamento do Chamado
                </Button>
              </CardContent>
            </Card>
          )}

          <Tabs value={tab} onValueChange={setTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2 max-w-[400px]">
              <TabsTrigger value="comments" className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4" /> Comentários
              </TabsTrigger>
              <TabsTrigger value="history" className="flex items-center gap-2">
                <History className="h-4 w-4" /> Histórico
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value="comments" className="mt-4 space-y-4">
              <Card>
              <CardContent className="pt-6 space-y-6">
                {(() => {
                  const all = comments || [];
                  const term = commentSearch.trim().toLowerCase();
                  // Busca dentro das interações. O comentário destacado pelo
                  // deep link é sempre incluído para garantir que o link do
                  // e-mail o encontre mesmo com filtros/paginação ativos.
                  const filtered = term
                    ? all.filter(
                        (c) =>
                          c.id === highlightCommentId ||
                          (c.body || "").toLowerCase().includes(term) ||
                          (c.author?.full_name || "").toLowerCase().includes(term),
                      )
                    : all;
                  return (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="search"
                          value={commentSearch}
                          onChange={(e) => setCommentSearch(e.target.value)}
                          placeholder="Buscar nas interações…"
                          className="h-9 w-full max-w-xs rounded-md border border-input bg-background px-3 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                          aria-label="Buscar nas interações do chamado"
                        />
                        <span className="text-xs text-muted-foreground whitespace-nowrap">
                          {filtered.length} de {commentsTotal}
                        </span>
                      </div>
                      {hasMoreComments && (
                        <div className="flex justify-center">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setCommentLimit((n) => n + COMMENTS_PAGE_SIZE)}
                          >
                            Carregar mensagens anteriores
                          </Button>
                        </div>
                      )}
                      <div className="space-y-6 max-h-[500px] overflow-y-auto pr-2">
                        {all.length === 0 ? (
                          <div className="text-center py-8 text-muted-foreground">
                            Nenhum comentário ainda.
                          </div>
                        ) : filtered.length === 0 ? (
                          <div className="text-center py-8 text-muted-foreground">
                            Nenhuma interação corresponde à busca.
                          </div>
                        ) : (
                          filtered.map((c) => (
                            <div
                              key={c.id}
                              id={`comment-${c.id}`}
                              data-comment-id={c.id}
                              className={`flex gap-3 scroll-mt-24 rounded-lg transition-colors ${
                                c.author_id === user?.id ? 'flex-row-reverse' : ''
                              } ${highlightCommentId === c.id ? 'ring-2 ring-primary/60 bg-primary/5 p-2' : ''}`}
                            >
                              <Avatar className="h-8 w-8 mt-1">
                                <AvatarImage src={c.author?.avatar_url || ""} />
                                <AvatarFallback>{c.author?.full_name?.charAt(0)}</AvatarFallback>
                              </Avatar>
                              <div className={`flex flex-col max-w-[80%] ${c.author_id === user?.id ? 'items-end' : ''}`}>
                                <div className="flex items-center gap-2 mb-1">
                                  <span className="text-xs font-semibold">{c.author?.full_name}</span>
                                  <span className="text-[10px] text-muted-foreground">
                                    {format(new Date(c.created_at), "dd/MM HH:mm", { locale: ptBR })}
                                  </span>
                                </div>
                                <div
                                  className={`p-3 rounded-lg text-sm ${
                                    c.author_id === ticket.user_id
                                      ? 'text-white'
                                      : 'bg-primary text-primary-foreground'
                                  } ${c.author_id === user?.id ? 'rounded-tr-none' : 'rounded-tl-none'}`}
                                  style={c.author_id === ticket.user_id ? { backgroundColor: 'var(--facom-orange)' } : undefined}
                                >
                                  <div className="whitespace-pre-wrap">{c.body}</div>
                                  <CommentAttachments commentId={c.id} />
                                </div>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </>
                  );
                })()}

                  {ticket.status !== 'fechado' && ticket.status !== 'resolvido' && ticket.status !== 'cancelado' && (
                    <div className="pt-4 border-t space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <DraftStatusBadge status={commentDraftStatus} />
                        {comment.length > 0 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              clearLiveAutosave(commentAutosaveScope, commentAutosaveUserId, "body");
                              setComment("");
                              toast.success("Rascunho descartado.");
                            }}
                            className="text-xs text-muted-foreground hover:text-destructive h-7"
                          >
                            Descartar rascunho
                          </Button>
                        )}
                      </div>
                      <Textarea 
                        ref={commentTextareaRef}
                        placeholder="Escreva um comentário ou tire uma dúvida... (cole prints com Ctrl+V)" 
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        className="min-h-[100px] resize-none"
                        onPaste={(e) => {
                          const files = extractClipboardFiles(e.clipboardData);
                          if (files.length === 0) return; // texto normal: deixa colar
                          e.preventDefault();
                          const { next, errors, added } = appendPendingAttachments(pendingAttachments, files);
                          if (added > 0) {
                            setPendingAttachments(next);
                            const isPrint = files.some((f) => f.type.startsWith("image/"));
                            toast.success(isPrint ? "Print colado! Veja a miniatura abaixo." : `${added} arquivo(s) anexado(s).`);
                          }
                          errors.forEach((msg) => toast.error(msg));
                        }}

                      />
                      <AttachmentComposer
                        attachments={pendingAttachments}
                        onChange={setPendingAttachments}
                        uploading={addCommentMutation.isPending}
                      />
                      <div className="flex justify-end gap-2">
                        {isTechnician &&
                          !(['fechado', 'resolvido', 'cancelado'] as string[]).includes(ticket.status as string) && (
                            <Button
                              variant="outline"
                              onClick={() => setIsCloseDialogOpen(true)}
                              disabled={addCommentMutation.isPending}
                            >
                              Finalizar atendimento
                            </Button>
                          )}

                        {canQuickCloseTicket && (
                          <Button
                            variant="outline"
                            className="border-amber-400 text-amber-700 hover:bg-amber-50"
                            disabled={registerContactAttemptMutation.isPending}
                            onClick={() => {
                              const note = window.prompt(
                                "Descreva brevemente esta tentativa de contato (canal, resultado, etc.). Deixe vazio para apenas registrar a tentativa.",
                                "",
                              );
                              if (note === null) return;
                              registerContactAttemptMutation.mutate(note);
                            }}
                            title="Registrar tentativa de contato ao solicitante no histórico do chamado"
                          >
                            {registerContactAttemptMutation.isPending
                              ? "Registrando..."
                              : "Registrar tentativa de contato"}
                          </Button>
                        )}

                        {canQuickCloseTicket && (
                          <Dialog open={isQuickCloseOpen} onOpenChange={(o) => {
                            setIsQuickCloseOpen(o);
                            if (!o) {
                              setQuickCloseReason("");
                              setQuickCloseConfirmed(false);
                              setQuickCloseNoResponse(false);
                              setQuickCloseNoResponseJustification("");
                              setQuickCloseAllowRating(true);
                            }
                          }}>
                            <DialogTrigger asChild>
                              <Button
                                variant="destructive"
                                disabled={addCommentMutation.isPending || quickCloseMutation.isPending}
                                title="Fechar chamado (admin / coordenador / técnico atribuído)"
                              >
                                Fechar chamado
                              </Button>
                            </DialogTrigger>
                            <DialogContent className="max-w-lg">
                              <DialogHeader>
                                <DialogTitle>Fechar chamado {formatTicketNumber(ticket.ticket_number)}</DialogTitle>
                                <DialogDescription>
                                  Informe a justificativa do fechamento. O texto será registrado no histórico, na auditoria e visível ao solicitante.
                                </DialogDescription>
                              </DialogHeader>
                              <div className="space-y-3 py-2">
                                <label className="text-sm font-bold uppercase tracking-wider text-red-600">
                                  Justificativa do fechamento <span className="text-red-600">*</span>
                                </label>
                                <Textarea
                                  placeholder="Descreva a justificativa do fechamento (mínimo 10 caracteres)..."
                                  value={quickCloseReason}
                                  onChange={(e) => setQuickCloseReason(e.target.value)}
                                  className="min-h-[120px] border-red-200 focus:border-red-500 bg-red-50/10"
                                  required
                                />
                                <p className="text-xs text-muted-foreground">
                                  Mínimo 10 caracteres. Esta informação aparecerá no histórico, na auditoria e nos comentários do chamado.
                                </p>

                                <label className="flex items-start gap-2 text-sm cursor-pointer select-none rounded-md border border-amber-300 bg-amber-50 p-3">
                                  <input
                                    type="checkbox"
                                    checked={quickCloseNoResponse}
                                    onChange={(e) => setQuickCloseNoResponse(e.target.checked)}
                                    className="mt-1"
                                  />
                                  <span>
                                    <strong>Fechamento por falta de resposta do solicitante.</strong>
                                    <br />
                                    Marque quando o chamado for encerrado abruptamente por ausência de retorno
                                    após tentativas de contato. Nesse caso o solicitante <strong>não será obrigado
                                    a avaliar</strong> e poderá abrir um novo chamado imediatamente.
                                  </span>
                                </label>

                                {quickCloseNoResponse && (
                                  <div className="space-y-2 rounded-md border border-amber-400 bg-amber-50/60 p-3">
                                    <label className="text-sm font-bold uppercase tracking-wider text-amber-700">
                                      Justificativa da falta de resposta <span className="text-red-600">*</span>
                                    </label>
                                    <Textarea
                                      placeholder="Descreva as tentativas de contato realizadas e por que o chamado está sendo encerrado sem retorno (mínimo 10 caracteres)..."
                                      value={quickCloseNoResponseJustification}
                                      onChange={(e) => setQuickCloseNoResponseJustification(e.target.value)}
                                      className="min-h-[100px] border-amber-300 focus:border-amber-500 bg-white"
                                      required
                                    />
                                    <p className="text-xs text-muted-foreground">
                                      Esta justificativa é obrigatória, será salva no chamado e ficará registrada no histórico e na auditoria.
                                    </p>
                                  </div>
                                )}

                                {/* Controle explícito de liberação da avaliação pelo solicitante.
                                    Desabilitado automaticamente quando o fechamento é por falta de
                                    resposta, pois nesse caso a avaliação já é dispensada. */}
                                <label
                                  className={`flex items-start gap-2 text-sm rounded-md border p-3 select-none ${
                                    quickCloseNoResponse
                                      ? "opacity-60 cursor-not-allowed border-muted bg-muted/30"
                                      : "cursor-pointer border-blue-300 bg-blue-50"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={quickCloseNoResponse ? false : quickCloseAllowRating}
                                    disabled={quickCloseNoResponse}
                                    onChange={(e) => setQuickCloseAllowRating(e.target.checked)}
                                    className="mt-1"
                                  />
                                  <span>
                                    <strong>Permitir que o solicitante avalie este atendimento.</strong>
                                    <br />
                                    Se desmarcado, o solicitante <strong>não poderá avaliar</strong> o chamado
                                    e será informado na tela do chamado que a avaliação foi desabilitada
                                    pelo responsável no fechamento.
                                  </span>
                                </label>

                                <label className="flex items-start gap-2 text-sm cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={quickCloseConfirmed}
                                    onChange={(e) => setQuickCloseConfirmed(e.target.checked)}
                                    className="mt-1"
                                  />
                                  <span>
                                    Confirmo que desejo <strong>fechar definitivamente</strong> este chamado.
                                    {quickCloseNoResponse
                                      ? " O solicitante será notificado do fechamento por falta de resposta e a avaliação não será exigida."
                                      : !quickCloseAllowRating
                                        ? " O solicitante será notificado e NÃO poderá avaliar este atendimento."
                                        : " O solicitante será notificado e precisará avaliar o atendimento antes de abrir um novo chamado."}
                                  </span>
                                </label>
                              </div>
                              <DialogFooter>
                                <Button
                                  variant="outline"
                                  onClick={() => setIsQuickCloseOpen(false)}
                                  disabled={quickCloseMutation.isPending}
                                >
                                  Cancelar
                                </Button>
                                <Button
                                  variant="destructive"
                                  onClick={() => quickCloseMutation.mutate({
                                    reason: quickCloseReason,
                                    noResponse: quickCloseNoResponse,
                                    noResponseJustification: quickCloseNoResponseJustification,
                                    allowRating: quickCloseAllowRating,
                                  })}
                                  disabled={
                                    quickCloseReason.trim().length < 10 ||
                                    !quickCloseConfirmed ||
                                    quickCloseMutation.isPending ||
                                    (quickCloseNoResponse && quickCloseNoResponseJustification.trim().length < 10)
                                  }
                                >
                                  {quickCloseMutation.isPending ? "Fechando..." : "Confirmar fechamento"}
                                </Button>

                              </DialogFooter>
                            </DialogContent>

                          </Dialog>

                        )}

                        {role === "administrador" && (
                          <AlertDialog open={isDeleteTicketOpen} onOpenChange={setIsDeleteTicketOpen}>
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="outline"
                                className="border-red-300 text-red-700 hover:bg-red-50 hover:text-red-800"
                                disabled={deleteTicketMutation.isPending}
                                title="Excluir chamado permanentemente (somente administrador)"
                              >
                                <Trash2 className="mr-2 h-4 w-4" /> Excluir chamado
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Excluir chamado {formatTicketNumber(ticket.ticket_number)}?</AlertDialogTitle>
                                <AlertDialogDescription asChild>
                                  <div className="space-y-2 text-sm">
                                    <p>
                                      Esta ação <strong>remove permanentemente</strong> o chamado, seus
                                      comentários, anexos e histórico. <strong>Não é possível desfazer.</strong>
                                    </p>
                                    <p className="text-muted-foreground">
                                      A exclusão não interfere no funcionamento do sistema — os demais
                                      chamados, filas, SLAs e relatórios seguem normalmente.
                                    </p>
                                  </div>
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel disabled={deleteTicketMutation.isPending}>
                                  Cancelar
                                </AlertDialogCancel>
                                <AlertDialogAction
                                  className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
                                  disabled={deleteTicketMutation.isPending}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    deleteTicketMutation.mutate();
                                  }}
                                >
                                  {deleteTicketMutation.isPending ? "Excluindo..." : "Excluir definitivamente"}
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}

                        <Button 
                          onClick={handleSendComment} 
                          disabled={(!comment.trim() && pendingAttachments.length === 0) || addCommentMutation.isPending}
                        >
                          <Send className="mr-2 h-4 w-4" /> Enviar Mensagem
                        </Button>
                      </div>

                    </div>
                  )}
                  {(ticket.status === 'resolvido' || ticket.status === 'fechado' || ticket.status === 'cancelado') && (
                    <div className="pt-4 border-t">
                      <div className="rounded-md border border-amber-300 bg-amber-50 text-amber-900 text-sm px-3 py-2">
                        Este chamado está <strong>{ticket.status}</strong>. Novos comentários e o
                        fechamento estão desabilitados. Use “Reabrir chamado” caso precise
                        retomar o atendimento.
                      </div>
                    </div>
                  )}



                </CardContent>
              </Card>
            </TabsContent>
            
            <TabsContent value="history" className="mt-4">
              <Card>
                <CardContent className="pt-6">
                  {!history || history.length === 0 ? (
                    <p className="text-center py-8 text-muted-foreground italic">
                      Nenhum registro de histórico para este chamado ainda.
                    </p>
                  ) : (
                    <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
                      {history.map((h: any) => {
                        const actionLabels: Record<string, { label: string; color: string }> = {
                          chamado_fechado: { label: "Chamado Fechado", color: "bg-green-100 text-green-700 border-green-300" },
                          chamado_reaberto: { label: "Chamado Reaberto", color: "bg-blue-100 text-blue-700 border-blue-300" },
                          tecnico_atribuido: { label: "Técnico Atribuído", color: "bg-indigo-100 text-indigo-700 border-indigo-300" },
                          atendimento_iniciado: { label: "Atendimento Iniciado", color: "bg-blue-100 text-blue-700 border-none" },
                          comentario: { label: "Comentário", color: "bg-blue-100 text-blue-700 border-blue-300" },
                          comentario_falhou: { label: "Falha em Comentário", color: "bg-red-100 text-red-700 border-red-300" },
                          notificacao_enviada: { label: "Notificação Enviada", color: "bg-emerald-100 text-emerald-700 border-emerald-300" },
                          notificacao_falhou: { label: "Falha em Notificação", color: "bg-red-100 text-red-700 border-red-300" },
                          notificacao_ignorada: { label: "Notificação Ignorada", color: "bg-yellow-100 text-yellow-700 border-yellow-300" },
                          resolvido: { label: "Resolvido", color: "bg-green-100 text-green-700 border-green-300" },
                          created: { label: "Chamado Aberto", color: "bg-purple-100 text-purple-700 border-purple-300" },
                          contact_attempt: { label: "Tentativa de Contato", color: "bg-amber-100 text-amber-800 border-amber-300" },
                          contact_attempt_led_to_closure: { label: "Contato → Fechamento", color: "bg-red-100 text-red-700 border-red-300" },
                        };
                        const meta = actionLabels[h.action] || { label: h.action, color: "bg-muted text-foreground border-border" };
                        const details = h.details;
                        const message = typeof details === "string" ? details : details?.message;
                        const isNoResponseClosure =
                          h.action === "chamado_fechado" &&
                          details && typeof details === "object" && (details as any).closed_no_response;
                        const ledToClosure =
                          h.action === "contact_attempt_led_to_closure" ||
                          (details && typeof details === "object" && (details as any).led_to_closure);
                        const cardHighlight = isNoResponseClosure
                          ? "border-red-300 bg-red-50/40"
                          : ledToClosure
                            ? "border-amber-400 bg-amber-50/40"
                            : "";
                        return (
                          <div key={h.id} className={`border rounded-lg p-3 bg-card hover:bg-muted/30 transition-colors ${cardHighlight}`}>
                            <div className="flex items-start justify-between gap-2 mb-2 flex-wrap">
                              <div className="flex items-center gap-2 flex-wrap">
                                <Badge variant="outline" className={meta.color}>
                                  {meta.label}
                                </Badge>
                                {isNoResponseClosure && (
                                  <Badge variant="outline" className="bg-red-100 text-red-700 border-red-300">
                                    Falta de resposta
                                  </Badge>
                                )}
                                {ledToClosure && h.action !== "chamado_fechado" && (
                                  <Badge variant="outline" className="bg-amber-100 text-amber-800 border-amber-300">
                                    Levou ao fechamento
                                  </Badge>
                                )}
                              </div>
                              <span className="text-xs text-muted-foreground">
                                {format(new Date(h.created_at), "dd/MM/yyyy HH:mm:ss", { locale: ptBR })}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                              <User className="h-3 w-3" />
                              <span>{h.actor?.full_name || h.actor?.email || "Sistema"}</span>
                            </div>
                            {message && (
                              <p className="text-sm mt-1">{message}</p>
                            )}
                            {details && typeof details === "object" && (
                              (details as any).closure_notes ||
                              (details as any).solution ||
                              (details as any).recipient_email ||
                              (details as any).no_response_justification ||
                              typeof (details as any).contact_attempts_count === "number" ||
                              (details as any).reopen_reason
                            ) && (
                              <div className="mt-2 space-y-1 text-xs bg-muted/40 rounded p-2">
                                {(details as any).closure_notes && (
                                  <div><span className="font-semibold">Observações:</span> {(details as any).closure_notes}</div>
                                )}
                                {(details as any).solution && (
                                  <div><span className="font-semibold">Solução:</span> {(details as any).solution}</div>
                                )}
                                {(details as any).no_response_justification && (
                                  <div className="text-red-700">
                                    <span className="font-semibold">Justificativa da falta de resposta:</span>{" "}
                                    {(details as any).no_response_justification}
                                  </div>
                                )}
                                {typeof (details as any).contact_attempts_count === "number" && (
                                  <div>
                                    <span className="font-semibold">Tentativas de contato consideradas:</span>{" "}
                                    {(details as any).contact_attempts_count}
                                  </div>
                                )}
                                {(details as any).reopen_reason && (
                                  <div><span className="font-semibold">Motivo da reabertura:</span> {(details as any).reopen_reason}</div>
                                )}
                                {(details as any).recipient_email && (
                                  <div><span className="font-semibold">Destinatário:</span> {(details as any).recipient_email}</div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

          </Tabs>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Informações do Chamado</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-4">
                <div className="flex justify-between items-start">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <User className="h-4 w-4" /> Proprietário
                  </div>
                  <div className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <p className="text-sm font-bold">
                        {(ticket as any).requester_full_name || ticket.requester?.full_name}
                      </p>
                      {(user?.id === ticket.user_id ||
                        role === "administrador" ||
                        role === "coordenador" ||
                        role === "tecnico") && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => setEditRequesterOpen(true)}
                          aria-label="Editar dados do solicitante"
                        >
                          <Pencil className="h-3 w-3" />
                        </Button>
                      )}
                    </div>
                    <p className="text-[10px] text-muted-foreground uppercase">{ticket.requester?.email}</p>
                    {(() => {
                      const phone = (ticket as any).requester_phone || ticket.requester?.phone;
                      if (!phone) return null;
                      const digits = String(phone).replace(/\D/g, "");
                      return (
                        <a
                          href={`tel:+55${digits}`}
                          className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                          aria-label={`Ligar para o solicitante ${phone}`}
                          title="Clique para ligar"
                        >
                          <Phone className="h-3 w-3" />
                          {phone}
                        </a>
                      );
                    })()}
                  </div>
                </div>

                {ticket.opened_by_id && ticket.opened_by_id !== ticket.user_id && (
                  <div className="flex justify-between items-center p-2 bg-primary/5 rounded-lg border border-primary/10">
                    <div className="flex items-center gap-2 text-[10px] font-bold text-primary uppercase">
                      <Users className="h-3 w-3" /> Aberto por
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-bold">{ticket.opener?.full_name || 'Sistema'}</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Calendar className="h-4 w-4" /> Data de Abertura
                </div>
                <div className="text-sm">
                  {format(new Date(ticket.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                </div>
              </div>

              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Tag className="h-4 w-4" /> Categoria
                </div>
                <div className="text-sm font-medium">
                  {ticket.category?.name}
                </div>
              </div>

              {ticket.location && (
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <MapPin className="h-4 w-4" /> Localização
                  </div>
                  <div className="text-sm">
                    {ticket.location}
                  </div>
                </div>
              )}

              <Separator />

              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Clock className="h-4 w-4" /> Prioridade
                </div>
                <Badge variant="outline" className="capitalize">
                  {ticket.priority}
                </Badge>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <AlertCircle className="h-4 w-4" /> SLA de Resolução
                  </div>
                  <div className="text-sm font-mono text-destructive">
                    {ticket.resolution_due_at ? format(new Date(ticket.resolution_due_at), "dd/MM HH:mm") : '--:--'}
                  </div>
                </div>
                <div className="h-2 bg-muted rounded-full overflow-hidden">
                  <div className="h-full bg-primary w-[45%]" />
                </div>
              </div>
            </CardContent>
          </Card>

          {(ticket.status === 'resolvido' || ticket.status === 'fechado') && user?.id === ticket.user_id && !(ticket as any).closed_no_response && (
            <Card className={`border-2 border-primary/20 shadow-xl overflow-hidden bg-primary/5 transition-opacity ${ticket.evaluation ? 'opacity-60 hover:opacity-100' : ''}`}>

              <CardHeader className="bg-primary/10">
                <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                  <Star className="h-5 w-5 text-primary" /> Avaliação do Atendimento
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-6">
                {!ticket.evaluation ? (
                  <div className="flex flex-col gap-6">
                    <div className="flex flex-col gap-3">
                      {ticket.ticket_number && (
                        <div className="flex justify-between items-center bg-background/50 p-4 rounded-xl border border-primary/5">
                          <span className="text-xs font-bold uppercase opacity-60">Chamado #</span>
                          <span className="text-lg font-black tracking-tighter text-primary">{formatTicketNumber(ticket.ticket_number)}</span>
                        </div>
                      )}
                      {ticket.technician && (
                        <div className="flex justify-between items-center bg-background/50 p-4 rounded-xl border border-primary/5">
                          <span className="text-xs font-bold uppercase opacity-60">Técnico Responsável</span>
                          <div className="flex items-center gap-2">
                             <Avatar className="h-6 w-6">
                               <AvatarImage src={ticket.technician.avatar_url || ""} />
                               <AvatarFallback className="text-[10px]">{ticket.technician.full_name?.charAt(0)}</AvatarFallback>
                             </Avatar>
                             <span className="text-sm font-bold">{ticket.technician.full_name}</span>
                          </div>
                        </div>
                      )}
                      {ticket.first_response_at && (
                        <div className="flex justify-between items-center bg-background/50 p-4 rounded-xl border border-primary/5">
                          <span className="text-xs font-bold uppercase opacity-60">Data de Atendimento</span>
                          <span className="text-sm font-bold">{format(new Date(ticket.first_response_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}</span>
                        </div>
                      )}
                      {ticket.resolved_at && (
                        <div className="flex justify-between items-center bg-background/50 p-4 rounded-xl border border-primary/5">
                          <span className="text-xs font-bold uppercase opacity-60">Data de Fechamento</span>
                          <span className="text-sm font-bold">{format(new Date(ticket.resolved_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}</span>
                        </div>
                      )}
                    </div>
                    <EvaluateAttentionWrapper label="Avalie aqui" className="mt-14">
                      <Button
                        className="w-full h-14 text-base font-black uppercase tracking-tight btn-3d-ai"
                        onClick={() => navigate(`/chamados/${ticketId}/avaliar`)}
                      >
                        <Star className="mr-2 h-5 w-5" />
                        Avaliar Atendimento
                      </Button>
                    </EvaluateAttentionWrapper>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-8 text-center space-y-4">
                    <div className="h-16 w-16 bg-green-100 rounded-full flex items-center justify-center">
                      <CheckCircle2 className="h-10 w-10 text-green-600" />
                    </div>
                    <div>
                      <h3 className="text-xl font-black uppercase tracking-tight text-green-700">Chamado Avaliado</h3>
                      <p className="text-sm font-medium text-muted-foreground">Obrigado por nos ajudar a melhorar o sistema!</p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {(ticket.status === 'resolvido' || ticket.status === 'fechado') && user?.id === ticket.user_id && (ticket as any).closed_no_response && (() => {
            // Diferencia entre "falta de resposta" (justificativa livre do atendente)
            // e "avaliação desabilitada pelo responsável" (mensagem padrão do sistema).
            const justification = String((ticket as any).no_response_justification || "");
            const ratingDisabledByResponsible = justification.startsWith(
              "Avaliação do solicitante desabilitada pelo responsável",
            );
            return (
              <Card className="border-2 border-amber-300 bg-amber-50/50">
                <CardHeader className="bg-amber-100/60">
                  <CardTitle className="text-base font-black uppercase tracking-tight flex items-center gap-2 text-amber-800">
                    <AlertCircle className="h-5 w-5" />
                    {ratingDisabledByResponsible ? "Avaliação não disponível" : "Fechado por falta de resposta"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4 space-y-3 text-sm">
                  {ratingDisabledByResponsible ? (
                    <>
                      <p className="text-amber-900">
                        A <strong>avaliação deste chamado foi desabilitada</strong> pelo responsável no
                        momento do fechamento. Você <strong>não precisa avaliar</strong> este atendimento
                        e já pode abrir um novo chamado normalmente.
                      </p>
                      <p className="text-xs text-amber-800">
                        Se ainda precisar de atendimento sobre o mesmo assunto, você pode reabrir este chamado dentro do prazo.
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-amber-900">
                        Este chamado foi encerrado abruptamente pelo atendimento por <strong>ausência de retorno</strong> às
                        tentativas de contato. Por esse motivo, a <strong>avaliação não é obrigatória</strong> e você já pode
                        abrir um novo chamado normalmente.
                      </p>
                      <p className="text-xs text-amber-800">
                        Se ainda precisar de atendimento sobre o mesmo assunto, você pode reabrir este chamado dentro do prazo.
                      </p>
                    </>
                  )}
                </CardContent>
              </Card>
            );
          })()}


          <Card>
            <CardHeader>
              <CardTitle className="text-base">Atribuição</CardTitle>
            </CardHeader>
            <CardContent>
              {ticket.assigned_to ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-10 w-10">
                      <AvatarImage src={ticket.technician?.avatar_url || ""} />
                      <AvatarFallback>{ticket.technician?.full_name?.charAt(0)}</AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium">{ticket.technician?.full_name}</p>
                      <p className="text-xs text-muted-foreground">Técnico Responsável</p>
                    </div>
                  </div>
                  {isTechnician && ticket.status !== "fechado" && ticket.status !== "resolvido" && ticket.status !== "cancelado" && (
                    <Button variant="outline" size="sm" className="w-full" onClick={() => setIsAssignDialogOpen(true)}>
                      <UserPlus className="mr-2 h-4 w-4" /> Reatribuir Técnico
                    </Button>
                  )}
                </div>
              ) : (
                <div className="text-center py-4 space-y-3">
                  <div className="bg-muted rounded-full w-12 h-12 flex items-center justify-center mx-auto">
                    <User className="h-6 w-6 text-muted-foreground/50" />
                  </div>
                  <p className="text-sm text-muted-foreground">Aguardando atribuição de técnico</p>
                  {isTechnician && (
                    <div className="space-y-2">
                      <Button variant="outline" size="sm" className="w-full" onClick={() => startServiceMutation.mutate()}>
                        Assumir Chamado
                      </Button>
                      <Button variant="default" size="sm" className="w-full" onClick={() => setIsAssignDialogOpen(true)}>
                        <UserPlus className="mr-2 h-4 w-4" /> Atribuir a Outro Técnico
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Dialog open={isAssignDialogOpen} onOpenChange={setIsAssignDialogOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Atribuir Chamado a um Técnico</DialogTitle>
                <DialogDescription>
                  Selecione o técnico responsável por este chamado. O técnico será notificado por e-mail.
                </DialogDescription>
              </DialogHeader>
              <div className="py-4 space-y-2">
                <label className="text-sm font-semibold">Técnico Responsável</label>
                <Select value={selectedTechnician} onValueChange={setSelectedTechnician}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione um técnico..." />
                  </SelectTrigger>
                  <SelectContent>
                    {technicians?.map((t: any) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.full_name || t.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsAssignDialogOpen(false)}>Cancelar</Button>
                <Button
                  disabled={!selectedTechnician || assignTicketMutation.isPending}
                  onClick={() => {
                    assignTicketMutation.mutate(selectedTechnician, {
                      onSuccess: () => {
                        setIsAssignDialogOpen(false);
                        setSelectedTechnician("");
                      },
                    });
                  }}
                >
                  Confirmar Atribuição
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

      </div>

      <EditRequesterDialog
        open={editRequesterOpen}
        onOpenChange={setEditRequesterOpen}
        ticketId={ticket.id}
        initial={{
          requester_full_name:
            (ticket as any).requester_full_name ?? ticket.requester?.full_name ?? null,
          requester_job_title: (ticket as any).requester_job_title ?? null,
          requester_phone:
            (ticket as any).requester_phone ?? ticket.requester?.phone ?? null,
        }}
      />

      <Dialog open={isReopenDialogOpen} onOpenChange={(open) => { setIsReopenDialogOpen(open); if (!open) setReopenReason(""); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Reabrir chamado {ticket?.ticket_number ? `#${formatTicketNumber(ticket.ticket_number)}` : ""}</DialogTitle>
            <DialogDescription>
              Informe o motivo da reabertura (mínimo 10 caracteres). Ao confirmar, o chamado voltará para atendimento e um e-mail com o motivo será enviado a todos os envolvidos (solicitante, técnico atribuído, comentadores e administradores).
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            ⚠️ <strong>Atenção:</strong> após a reabertura, se houver <strong>duas tentativas de contato do administrador
            ou técnico sem resposta sua</strong>, o chamado será fechado imediatamente por falta de interação e você não
            será obrigado a avaliá-lo.
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">
              Motivo da reabertura <span className="text-red-600">*</span>
            </label>
            <Textarea
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Descreva por que o chamado precisa ser reaberto..."
              rows={5}
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              {reopenReason.trim().length}/10 caracteres mínimos
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => { setIsReopenDialogOpen(false); setReopenReason(""); }}
              disabled={reopenTicketMutation.isPending}
            >
              Cancelar
            </Button>
            <Button
              onClick={() => reopenTicketMutation.mutate(reopenReason)}
              disabled={reopenTicketMutation.isPending || reopenReason.trim().length < 10}
            >
              {reopenTicketMutation.isPending ? "Reabrindo..." : "Confirmar reabertura"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Diálogo de confirmação para publicar resposta no chamado */}
      <Dialog open={isPublishReplyOpen} onOpenChange={setIsPublishReplyOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publicar resposta no chamado</DialogTitle>
            <DialogDescription>
              Ao confirmar, sua resposta será registrada no chamado e todos os envolvidos
              (solicitante, técnico atribuído, comentadores e administradores) serão notificados
              por e-mail e por notificação na tela.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md border bg-muted/40 p-3 max-h-[40vh] overflow-auto whitespace-pre-wrap text-sm">
            {comment.trim() || "[somente anexos]"}
          </div>
          {pendingAttachments.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {pendingAttachments.length} anexo(s) serão enviados junto com a resposta.
            </p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsPublishReplyOpen(false)}
              disabled={addCommentMutation.isPending}
            >
              Cancelar
            </Button>
            <Button
              onClick={confirmPublishReply}
              disabled={addCommentMutation.isPending}
            >
              <Send className="mr-2 h-4 w-4" />
              {addCommentMutation.isPending ? "Publicando..." : "Publicar e notificar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

