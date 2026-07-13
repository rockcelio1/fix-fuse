import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { perfFlags } from "@/lib/perf/flags";
import {
  patchListItemById,
  removeListItemById,
  snapshotListItemById,
  prependListItem,
} from "@/lib/query-cache-patch";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
  Plus, 
  Search, 
  Filter, 
  MoreVertical, 
  Eye,
  Ticket,
  ArrowUpDown,
  CheckCircle2,
  Trash2,
  Edit,
  RefreshCw,
  Gem,
  History,
  Columns3,
  List
} from "lucide-react";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useColumnWidths } from "@/hooks/use-column-widths";
import { useColumnOrder, useTableDensity } from "@/hooks/use-column-preferences";
import { ResizableTableHead } from "@/components/tickets/ResizableTableHead";
import { MIN_CLOSE_JUSTIFICATION } from "@/lib/ticketClose";

import { canReopenTicket } from "@/utils/businessDays";
import { formatTicketNumber } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";

import { TicketAIConsultant } from "@/components/tickets/TicketAIConsultant";

export default function TicketListPage() {

const statusMap: Record<string, { label: string; color: string }> = {
  novo: { label: "Novo", color: "bg-blue-500 hover:bg-blue-600" },
  triagem: { label: "Em Triagem", color: "bg-purple-500 hover:bg-purple-600" },
  atribuido: { label: "Atribuído", color: "bg-indigo-500 hover:bg-indigo-600" },
  em_atendimento: { label: "Em Atendimento", color: "bg-orange-500 hover:bg-orange-600" },
  aguardando_solicitante: { label: "Aguardando Solicitante", color: "bg-yellow-500 hover:bg-yellow-600" },
  aguardando_fornecedor: { label: "Aguardando Fornecedor", color: "bg-amber-600 hover:bg-amber-700" },
  resolvido: { label: "Resolvido", color: "bg-green-500 hover:bg-green-600" },
  fechado: { label: "Fechado", color: "bg-slate-500 hover:bg-slate-600" },
  cancelado: { label: "Cancelado", color: "bg-red-500 hover:bg-red-600" },
};

// Tarja (faixa lateral) por status — sinaliza visualmente abertura, resposta e finalização.
const stripeMap: Record<string, string> = {
  novo: "border-l-4 border-l-blue-500",
  triagem: "border-l-4 border-l-purple-500",
  atribuido: "border-l-4 border-l-indigo-500",
  em_atendimento: "border-l-4 border-l-orange-500",
  aguardando_solicitante: "border-l-4 border-l-yellow-500",
  aguardando_fornecedor: "border-l-4 border-l-amber-600",
  resolvido: "border-l-4 border-l-green-500",
  fechado: "border-l-4 border-l-slate-500",
  cancelado: "border-l-4 border-l-red-500",
};

const priorityMap: Record<string, { label: string; color: string }> = {
  baixa: { label: "Baixa", color: "text-blue-600 bg-blue-50" },
  media: { label: "Média", color: "text-yellow-600 bg-yellow-50" },
  alta: { label: "Alta", color: "text-orange-600 bg-orange-50" },
  critica: { label: "Crítica", color: "text-red-600 bg-red-50" },
};

  const [searchParams, setSearchParams] = useSearchParams();
  const searchParam = searchParams.get("search") || "";
  const sortFieldParam = searchParams.get("sortField") || "created_at";
  const sortDirectionParam = (searchParams.get("sortDirection") as "asc" | "desc") || "desc";
  const categoryParam = searchParams.get("category") || "";
  const subcategoryParam = searchParams.get("subcategory") || "";
  const dateFromParam = searchParams.get("dateFrom") || "";
  const dateToParam = searchParams.get("dateTo") || "";
  const pageParam = Math.max(1, Number(searchParams.get("page") || "1"));
  const viewMode = searchParams.get("view") === "kanban" ? "kanban" : "list";
  const kanbanStyleParam = (searchParams.get("kanbanStyle") as "cozy" | "compact" | "detailed" | "vivid" | "3d") || "3d";

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, role } = useCurrentUser();
  const isAdmin = role === "administrador";
  const DEFAULT_COLS = { number: 120, title: 260, category: 160, subcategory: 160, priority: 120, status: 140, created: 120, actions: 140 };
  const DEFAULT_ORDER = ["number", "title", "category", "subcategory", "priority", "status", "created", "actions"];
  const { widths, setWidth, setWidthLive, reset: resetColumnWidths, saveAsSystemDefault } = useColumnWidths("tickets_list", DEFAULT_COLS);
  const { order: columnOrder, move: moveColumn, reset: resetColumnOrder } = useColumnOrder("tickets_list", DEFAULT_ORDER);
  const { density, setDensity } = useTableDensity("tickets_list", "comfortable");

  const [searchTerm, setSearchTerm] = useState(searchParam || "");
  const [sortField, setSortField] = useState<string>(sortFieldParam || "created_at");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">(sortDirectionParam || "desc");
  const [categoryFilter, setCategoryFilter] = useState<string>(categoryParam);
  const [subcategoryFilter, setSubcategoryFilter] = useState<string>(subcategoryParam);
  const [dateFrom, setDateFrom] = useState<string>(dateFromParam);
  const [dateTo, setDateTo] = useState<string>(dateToParam);
  const [page, setPage] = useState(pageParam - 1);
  const pageSize = viewMode === "kanban" ? 50 : 20;
  const allowedSortFields = new Set(["ticket_number", "title", "category_id", "subcategory_id", "priority", "status", "created_at"]);

  const [closeTarget, setCloseTarget] = useState<{ id: string; number?: string } | null>(null);
  const [closeJustification, setCloseJustification] = useState("");
  const [reopenTarget, setReopenTarget] = useState<{ id: string; number?: string } | null>(null);
  const [reopenReason, setReopenReason] = useState("");

  // Carrega categorias/subcategorias para os filtros (somente ativas)
  const { data: catData } = useQuery({
    queryKey: ["tickets-filter-categories"],
    queryFn: async () => {
      const [{ data: cats }, { data: subs }] = await Promise.all([
        supabase.from("ticket_categories").select("id, name").eq("active", true).order("name"),
        supabase.from("ticket_subcategories").select("id, name, category_id").eq("active", true).order("name"),
      ]);
      return { categories: cats ?? [], subcategories: subs ?? [] };
    },
    staleTime: 5 * 60_000,
  });

  const filteredSubcategories = (catData?.subcategories ?? []).filter(
    (s: any) => !categoryFilter || s.category_id === categoryFilter
  );

  useEffect(() => {
    if (!user) return;

    const isSolicitante = role === 'solicitante';
    const channelName = `tickets-list-${isSolicitante ? `req-${user.id}` : 'staff'}`;
    const channel = supabase.channel(channelName);

    // Etapa 3 — patch granular: UPDATEs aplicam-se diretamente no cache,
    // sem refetch. Preserva rolagem, página e filtros.
    const onUpdate = (payload: any) => {
      const updated = payload?.new;
      if (!updated?.id) return;
      console.info(
        `[tickets-list-rt] UPDATE id=${updated.id} status=${updated.status} → patch in-place`,
      );
      queryClient.setQueriesData<{ data: any[]; count: number } | undefined>(
        { queryKey: ["tickets"] },
        (old) => {
          if (!old?.data) return old;
          let touched = false;
          const data = old.data.map((t: any) => {
            if (t.id !== updated.id) return t;
            touched = true;
            // Preserva campos joinados (profiles, ticket_categories) que o
            // payload do Realtime não traz.
            return { ...t, ...updated };
          });
          return touched ? { ...old, data } : old;
        },
      );
    };

    // INSERT/DELETE alteram totalCount e paginação — fallback para invalidação
    // granular apenas das queries de tickets (sem tocar outras chaves).
    const onInsertOrDelete = (payload: any) => {
      console.info(
        `[tickets-list-rt] ${payload?.eventType} id=${payload?.new?.id || payload?.old?.id} → invalidate(["tickets"])`,
      );
      queryClient.invalidateQueries({ queryKey: ["tickets"] });
    };

    const filter = isSolicitante ? `user_id=eq.${user.id}` : undefined;

    channel
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "tickets", ...(filter ? { filter } : {}) },
        onUpdate,
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "tickets", ...(filter ? { filter } : {}) },
        onInsertOrDelete,
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "tickets", ...(filter ? { filter } : {}) },
        onInsertOrDelete,
      )
      .subscribe((status) => {
        console.info(`[tickets-list-rt] canal="${channelName}" status="${status}"`);
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient, user?.id, role]);


  const updateFilters = (updates: any) => {
    const newParams = new URLSearchParams(searchParams);
    Object.keys(updates).forEach(key => {
      if (updates[key]) newParams.set(key, updates[key]);
      else newParams.delete(key);
    });
    setSearchParams(newParams);
  };

  const handleSearchChange = (val: string) => {
    setSearchTerm(val);
    setPage(0); // Reset to first page on search
    updateFilters({ search: val, page: "" });
  };

  const handleSort = (field: string) => {
    const newDir = sortField === field && sortDirection === "asc" ? "desc" : "asc";
    setSortField(field);
    setSortDirection(newDir);
    setPage(0);
    updateFilters({ sortField: field, sortDirection: newDir, page: "" });
  };

  const handlePageChange = (nextPage: number) => {
    const safePage = Math.max(0, nextPage);
    setPage(safePage);
    updateFilters({ page: safePage > 0 ? String(safePage + 1) : "" });
  };

  const ticketDetailPath = (ticketId: string) => {
    const currentParams = new URLSearchParams(searchParams);
    const query = currentParams.toString();
    const returnTo = `/chamados${query ? `?${query}` : ""}`;
    return `/chamados/${ticketId}?returnTo=${encodeURIComponent(returnTo)}`;
  };

  const { data: ticketsData, isLoading, isFetching } = useQuery({
    queryKey: ["tickets", searchTerm, sortField, sortDirection, page, categoryFilter, subcategoryFilter, viewMode, dateFrom, dateTo],
    queryFn: async () => {
      // Primeiro verificar se há avaliações pendentes
      let hasPending = false;
      if (role === 'solicitante' && user) {
        const { data: pendingData } = await supabase
          .from("tickets")
          .select("id")
          .eq("user_id", user.id)
          .eq("status", "resolvido")
          .is("rating", null)
          .limit(1);
        hasPending = !!pendingData && pendingData.length > 0;
      }

      let query = supabase
        .from("tickets")
        .select(`
          *,
          profiles!tickets_user_id_fkey (full_name),
          ticket_categories (name),
          ticket_subcategories (name)
        `, { count: 'exact' });

      if (role === 'solicitante' && user) {
        query = query.eq("user_id", user.id);

        if (hasPending) {
          query = query.neq("status", "novo");
        }
      }

      if (searchTerm) {
        query = query.or(`title.ilike.%${searchTerm}%,ticket_number.ilike.%${searchTerm}%`);
      }

      if (categoryFilter) {
        query = query.eq("category_id", categoryFilter);
      }
      if (subcategoryFilter) {
        query = query.eq("subcategory_id", subcategoryFilter);
      }
      if (dateFrom) {
        const fromISO = new Date(`${dateFrom}T00:00:00`).toISOString();
        query = query.gte("created_at", fromISO);
      }
      if (dateTo) {
        const toISO = new Date(`${dateTo}T23:59:59.999`).toISOString();
        query = query.lte("created_at", toISO);
      }

      const safeSortField = allowedSortFields.has(sortField) ? sortField : "created_at";
      query = query.order(safeSortField, { ascending: sortDirection === "asc" });


      if (viewMode === "kanban") {
        query = query.limit(pageSize);
      } else {
        query = query.range(page * pageSize, (page + 1) * pageSize - 1);
      }

      const { data, error, count } = await query;

      if (error) throw error;
      return { data, count };
    },
    // Etapa 3 — cache inteligente: lista mantida em cache por filtro/página;
    // Realtime entrega updates sem refetch.
    staleTime: 15_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    // Mantém a lista anterior visível enquanto refaz a busca ao mudar
    // filtros/ordenação/paginação — evita "flash" de tela em branco e faz a
    // troca de opções parecer uma atualização somente do item alterado.
    placeholderData: keepPreviousData,
  });

  const tickets = ticketsData?.data ?? [];
  const totalCount = ticketsData?.count ?? 0;
  const totalPages = Math.ceil(totalCount / pageSize);

  // Helpers de cache granular para a lista de chamados.
  // Etapa 3 — Atualização parcial: nenhuma mutation faz invalidateQueries(["tickets"])
  // global; cada uma faz patch in-place no cache, preservando página/rolagem/filtros.
  const patchTicketInCache = (id: string, patch: Record<string, any>) => {
    queryClient.setQueriesData<{ data: any[]; count: number } | undefined>(
      { queryKey: ["tickets"] },
      (old) => {
        if (!old?.data) return old;
        let touched = false;
        const data = old.data.map((t: any) => {
          if (t.id !== id) return t;
          touched = true;
          return { ...t, ...patch };
        });
        return touched ? { ...old, data } : old;
      },
    );
  };

  const removeTicketFromCache = (id: string) => {
    queryClient.setQueriesData<{ data: any[]; count: number } | undefined>(
      { queryKey: ["tickets"] },
      (old) => {
        if (!old?.data) return old;
        const data = old.data.filter((t: any) => t.id !== id);
        if (data.length === old.data.length) return old;
        return { ...old, data, count: Math.max(0, (old.count ?? data.length) - 1) };
      },
    );
  };

  const snapshotTicket = (id: string): any | undefined => {
    const queries = queryClient.getQueriesData<{ data: any[] } | undefined>({ queryKey: ["tickets"] });
    for (const [, value] of queries) {
      const found = value?.data?.find((t: any) => t.id === id);
      if (found) return found;
    }
    return undefined;
  };

  /**
   * Refetch cirúrgico: busca APENAS a linha do ticket alterado no backend e
   * mescla no cache existente. Não dispara re-render da lista/kanban inteira,
   * preserva rolagem, seleção e paginação — só o card afetado é atualizado.
   */
  const refetchTicketById = async (id: string) => {
    try {
      const { data, error } = await supabase
        .from("tickets")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (error || !data) return;
      patchTicketInCache(id, data);
    } catch (e) {
      console.warn("[refetchTicketById] falhou:", e);
    }
  };

  const deleteTicketMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("tickets").delete().eq("id", id);
      if (error) throw error;
    },
    onMutate: async (id: string) => {
      if (!perfFlags.optimisticUpdates) return { snapshot: undefined };
      await queryClient.cancelQueries({ queryKey: ["tickets"] });
      const snapshot = snapshotTicket(id);
      removeTicketFromCache(id);
      return { snapshot };
    },
    onSuccess: () => {
      toast.success("Chamado excluído com sucesso");
    },
    onError: (error: any, id, ctx: any) => {
      // Rollback: reinsere o ticket removido.
      if (ctx?.snapshot) {
        queryClient.setQueriesData<{ data: any[]; count: number } | undefined>(
          { queryKey: ["tickets"] },
          (old) => (old?.data ? { ...old, data: [ctx.snapshot, ...old.data], count: (old.count ?? 0) + 1 } : old),
        );
      }
      toast.error("Erro ao excluir chamado: " + error.message);
    },
  });

  const closeTicketMutation = useMutation({
    mutationFn: async ({ id, justification }: { id: string; justification: string }) => {
      const reason = (justification || "").trim();
      if (reason.length < MIN_CLOSE_JUSTIFICATION) {
        throw new Error(`Informe a justificativa do fechamento (mínimo ${MIN_CLOSE_JUSTIFICATION} caracteres).`);
      }

      const { data: ticket } = await supabase.from("tickets").select("*").eq("id", id).single();

      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from("tickets")
        .update({
          status: "fechado",
          closed_at: nowIso,
          closed_by: user?.id,
          resolved_at: ticket?.resolved_at || nowIso,
          closure_reason: reason,
        } as any)
        .eq("id", id);

      if (error) throw error;

      // Registrar no histórico (dispara notificações/e-mails para envolvidos via triggers do backend)
      await supabase.from("ticket_history").insert({
        ticket_id: id,
        action: "chamado_fechado",
        actor_id: user?.id,
        details: {
          message: `Chamado ${ticket?.ticket_number || ""} fechado por ${user?.full_name || user?.email || "usuário"}`,
          closure_reason: reason,
          closed_by: { id: user?.id, name: user?.full_name, email: user?.email },
          closed_at: nowIso,
        },
      } as any);

      // Notificação in-app para o solicitante (e-mails para envolvidos são enfileirados pelos triggers)
      if (ticket) {
        await supabase.from("notifications").insert({
          user_id: ticket.user_id,
          title: "Chamado Fechado - Avaliação Necessária",
          body: `Seu chamado ${formatTicketNumber(ticket.ticket_number)} foi fechado. Por favor, avalie o atendimento.`,
          link: `/chamados/${ticket.id}`,
        } as any);
      }
    },
    onMutate: async ({ id }) => {
      if (!perfFlags.optimisticUpdates) return { snapshot: undefined };
      await queryClient.cancelQueries({ queryKey: ["tickets"] });
      const snapshot = snapshotTicket(id);
      patchTicketInCache(id, { status: "fechado", closed_at: new Date().toISOString() });
      return { snapshot };
    },
    onSuccess: (_data, vars) => {
      toast.success("Chamado fechado com sucesso. Os envolvidos serão notificados por e-mail.");
      setCloseTarget(null);
      setCloseJustification("");
      // Refetch cirúrgico: só o card afetado é atualizado — sem re-render global.
      void refetchTicketById(vars.id);
    },
    onError: (error: any, vars, ctx: any) => {
      if (ctx?.snapshot) patchTicketInCache(vars.id, ctx.snapshot);
      toast.error("Erro ao fechar chamado: " + error.message);
    },
  });

  const reopenTicketMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const trimmed = (reason || "").trim();
      if (trimmed.length < MIN_CLOSE_JUSTIFICATION) {
        throw new Error(`Informe o motivo da reabertura (mínimo ${MIN_CLOSE_JUSTIFICATION} caracteres).`);
      }

      const { data: ticket } = await supabase.from("tickets").select("*").eq("id", id).single();

      if (!canReopenTicket(ticket?.resolved_at || ticket?.closed_at)) {
        throw new Error("O prazo máximo de 5 dias úteis para reabertura expirou. Por favor, abra um novo chamado.");
      }

      // Publica comentário com o motivo → dispara e-mail ticket_comment para todos os envolvidos
      await supabase.from("ticket_comments").insert({
        ticket_id: id,
        user_id: user?.id,
        content: `🔄 Motivo da reabertura: ${trimmed}`,
      } as any);

      const newStatus = ticket?.assigned_to ? "em_atendimento" : "novo";

      // Update status → dispara trigger ticket_reopened (e-mail + in-app para envolvidos)
      const { error } = await supabase
        .from("tickets")
        .update({
          status: newStatus,
          resolved_at: null,
          closed_at: null,
        })
        .eq("id", id);
      if (error) throw error;

      // Registrar no histórico
      await supabase.from("ticket_history").insert({
        ticket_id: id,
        action: "chamado_reaberto",
        actor_id: user?.id,
        details: {
          message: `Chamado ${ticket?.ticket_number || ""} reaberto por ${user?.full_name || user?.email || "usuário"}`,
          reopen_reason: trimmed,
          reopened_at: new Date().toISOString(),
        },
      } as any);

      return { newStatus };
    },
    onSuccess: (_data, vars) => {
      toast.success("Chamado reaberto. Os envolvidos serão notificados por e-mail.");
      setReopenTarget(null);
      setReopenReason("");
      // Refetch cirúrgico do ticket alterado — preserva scroll e seleção do kanban.
      void refetchTicketById(vars.id);
    },
    onError: (error: any) => {
      toast.error("Erro ao reabrir chamado: " + error.message);
    },
  });

  const filteredTickets = tickets;
  const kanbanStatuses = ["novo", "triagem", "atribuido", "em_atendimento", "aguardando_solicitante", "aguardando_fornecedor", "resolvido", "fechado"];
  const kanbanTickets = kanbanStatuses.map((status) => ({
    status,
    tickets: filteredTickets.filter((ticket: any) => ticket.status === status),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Meus Chamados</h1>
          <p className="text-muted-foreground">
            Visualize e acompanhe o andamento de suas solicitações.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => navigate("/chamados/novo")} className="gap-2 text-blue-600 border-blue-200">
            <History className="h-4 w-4" /> Rascunhos
          </Button>
          <Button onClick={() => navigate("/chamados/novo")}>
            <Plus className="mr-2 h-4 w-4" /> Novo Chamado
          </Button>
        </div>
      </div>

      <TicketAIConsultant />

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
            <div className="relative w-full md:w-96">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Pesquisar por título ou número..."
                className="pl-9"
                value={searchTerm}
                onChange={(e) => handleSearchChange(e.target.value)}
              />
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto">
              <Select
                value={categoryFilter || "all"}
                onValueChange={(v) => {
                  const next = v === "all" ? "" : v;
                  setCategoryFilter(next);
                  setSubcategoryFilter("");
                  setPage(0);
                  updateFilters({ category: next, subcategory: "", page: "" });
                }}
              >
                <SelectTrigger className="w-full sm:w-48">
                  <SelectValue placeholder="Categoria" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as categorias</SelectItem>
                  {(catData?.categories ?? []).map((c: any) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={subcategoryFilter || "all"}
                onValueChange={(v) => {
                  const next = v === "all" ? "" : v;
                  setSubcategoryFilter(next);
                  setPage(0);
                  updateFilters({ subcategory: next, page: "" });
                }}
                disabled={!categoryFilter}
              >
                <SelectTrigger className="w-full sm:w-56">
                  <SelectValue placeholder={categoryFilter ? "Subcategoria" : "Selecione categoria"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as subcategorias</SelectItem>
                  {filteredSubcategories.map((s: any) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex items-center gap-1">
                <Input
                  type="date"
                  aria-label="Data de abertura inicial"
                  className="w-full sm:w-[9.5rem]"
                  value={dateFrom}
                  onChange={(e) => {
                    const v = e.target.value;
                    setDateFrom(v);
                    setPage(0);
                    updateFilters({ dateFrom: v, page: "" });
                  }}
                />
                <span className="text-xs text-muted-foreground px-1">até</span>
                <Input
                  type="date"
                  aria-label="Data de abertura final"
                  className="w-full sm:w-[9.5rem]"
                  value={dateTo}
                  onChange={(e) => {
                    const v = e.target.value;
                    setDateTo(v);
                    setPage(0);
                    updateFilters({ dateTo: v, page: "" });
                  }}
                />
              </div>
              <Select
                value={sortField === "created_at" ? (sortDirection === "desc" ? "recent" : "oldest") : "custom"}
                onValueChange={(v) => {
                  if (v === "custom") return;
                  const dir = v === "recent" ? "desc" : "asc";
                  setSortField("created_at");
                  setSortDirection(dir);
                  setPage(0);
                  updateFilters({ sortField: "created_at", sortDirection: dir, page: "" });
                }}
              >
                <SelectTrigger className="w-full sm:w-40" aria-label="Ordenar por abertura">
                  <SelectValue placeholder="Ordenar" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="recent">Mais recentes</SelectItem>
                  <SelectItem value="oldest">Mais antigos</SelectItem>
                </SelectContent>
              </Select>
              {(categoryFilter || subcategoryFilter || dateFrom || dateTo) && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="min-h-11"
                  onClick={() => {
                    setCategoryFilter("");
                    setSubcategoryFilter("");
                    setDateFrom("");
                    setDateTo("");
                    setPage(0);
                    updateFilters({ category: "", subcategory: "", dateFrom: "", dateTo: "", page: "" });
                  }}
                >
                  Limpar
                </Button>
              )}

              <div className="flex items-center gap-1" role="group" aria-label="Modo de visualização">
                <span className="text-xs text-muted-foreground hidden lg:inline">Ver como:</span>
                <div className="flex rounded-md border overflow-hidden">
                  <Button
                    type="button"
                    variant={viewMode === "list" ? "secondary" : "ghost"}
                    size="sm"
                    className="rounded-none gap-1"
                    onClick={() => {
                      setPage(0);
                      updateFilters({ view: "", page: "" });
                    }}
                    title="Visualizar como lista"
                    aria-pressed={viewMode === "list"}
                  >
                    <List className="h-4 w-4" /> <span className="hidden sm:inline">Lista</span>
                  </Button>
                  <Button
                    type="button"
                    variant={viewMode === "kanban" ? "secondary" : "ghost"}
                    size="sm"
                    className="rounded-none gap-1"
                    onClick={() => {
                      setPage(0);
                      updateFilters({ view: "kanban", page: "" });
                    }}
                    title="Visualizar como Kanban (arraste o olhar entre colunas de status)"
                    aria-pressed={viewMode === "kanban"}
                  >
                    <Columns3 className="h-4 w-4" /> <span className="hidden sm:inline">Kanban</span>
                  </Button>
                </div>
              </div>
              {viewMode === "list" && (
                <>
                  <Select value={density} onValueChange={(v) => setDensity(v as any)}>
                    <SelectTrigger className="h-11 min-h-11 w-40" aria-label="Densidade das linhas">
                      <SelectValue placeholder="Densidade" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="comfortable">Confortável</SelectItem>
                      <SelectItem value="compact">Compacto</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    type="button" variant="ghost" size="sm"
                    className="min-h-11"
                    onClick={() => { resetColumnWidths(); resetColumnOrder(); }}
                    title="Restaurar largura e ordem das colunas"
                  >
                    <RefreshCw className="h-4 w-4 mr-1" /> Resetar colunas
                  </Button>
                  {isAdmin && (
                    <Button
                      type="button" variant="outline" size="sm"
                      className="min-h-11"
                      onClick={saveAsSystemDefault}
                      title="Salvar as larguras atuais como padrão do sistema para todos"
                    >
                      Salvar como padrão
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {/* Indicador sutil de atualização sem ocultar o conteúdo atual */}
          {isFetching && !isLoading && (
            <div
              aria-live="polite"
              className="mb-2 inline-flex items-center gap-2 text-xs text-muted-foreground"
            >
              <RefreshCw className="h-3 w-3 animate-spin" />
              Atualizando...
            </div>
          )}
          {isLoading && !ticketsData ? (
            <div className="flex justify-center py-8 text-muted-foreground">
              Carregando chamados...
            </div>
          ) : filteredTickets?.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Ticket className="h-12 w-12 text-muted-foreground/50 mb-4" />
              <h3 className="text-lg font-medium">Nenhum chamado encontrado</h3>
              <p className="text-muted-foreground max-w-sm mx-auto mt-2">
                Não encontramos nenhum chamado com os critérios informados. 
                Que tal abrir um novo chamado?
              </p>
              <Button 
                variant="outline" 
                className="mt-4"
                onClick={() => navigate("/chamados/novo")}
              >
                Abrir Novo Chamado
              </Button>
            </div>
          ) : viewMode === "kanban" ? (
            <div className="space-y-4">
              <div className="rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-muted-foreground flex flex-wrap items-center gap-2">
                <Columns3 className="h-3.5 w-3.5 text-primary" />
                <span>
                  Dica: alterne entre <strong>Lista</strong> <List className="inline h-3 w-3" /> e <strong>Kanban</strong> <Columns3 className="inline h-3 w-3" /> pelos botões no topo. Passe o mouse sobre um card para ver os detalhes e clique para abrir e dar andamento.
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                <span>Kanban com {filteredTickets.length} chamados filtrados</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs">Estilo:</span>
                  <Select
                    value={kanbanStyleParam}
                    onValueChange={(v) => updateFilters({ kanbanStyle: v === "3d" ? "" : v })}
                  >
                    <SelectTrigger className="h-8 w-40" aria-label="Estilo do Kanban">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="3d">3D Espelhado</SelectItem>
                      <SelectItem value="cozy">Confortável</SelectItem>
                      <SelectItem value="compact">Compacto</SelectItem>
                      <SelectItem value="detailed">Detalhado</SelectItem>
                      <SelectItem value="vivid">Colorido</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {totalCount > pageSize && <span>Exibindo os {pageSize} mais recentes para manter desempenho</span>}
              </div>
              <div
                className={`grid gap-3 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-8 ${kanbanStyleParam === "3d" ? "kanban-3d-scene" : ""}`}
              >
                {kanbanTickets.map(({ status, tickets: statusTickets }) => {
                  const isVivid = kanbanStyleParam === "vivid";
                  const is3D = kanbanStyleParam === "3d";
                  const columnBg = isVivid
                    ? (statusMap[status]?.color?.split(" ")[0]?.replace("bg-", "bg-") || "bg-muted/30") + "/10"
                    : is3D
                    ? "bg-gradient-to-b from-background to-muted/40"
                    : "bg-muted/20";
                  return (
                  <div
                    key={status}
                    className={`rounded-md border ${columnBg} min-h-[220px] ${isVivid ? "border-2" : ""} ${is3D ? "kanban-3d-column shadow-xl" : ""}`}
                  >
                    <div className="p-3 border-b flex items-center justify-between gap-2">
                      <Badge className={statusMap[status]?.color}>{statusMap[status]?.label || status}</Badge>
                      <span className="text-xs font-semibold text-muted-foreground">{statusTickets.length}</span>
                    </div>
                    <div className={kanbanStyleParam === "compact" ? "p-1.5 space-y-1" : "p-2 space-y-2"}>
                      {statusTickets.length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-8">Sem chamados</p>
                      ) : (
                        statusTickets.map((ticket: any) => {
                          const isCompact = kanbanStyleParam === "compact";
                          const isDetailed = kanbanStyleParam === "detailed";
                          const cardBase = `w-full text-left rounded-md border bg-background transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:-translate-y-0.5 hover:shadow-lg hover:border-primary/60 hover:bg-muted/40 hover:scale-[1.02] cursor-pointer ${stripeMap[ticket.status] || ''} ${isCompact ? "p-2" : "p-3"} ${is3D ? "kanban-3d-card" : ""}`;
                          return (
                            <HoverCard key={ticket.id} openDelay={120} closeDelay={80}>
                              <HoverCardTrigger asChild>
                                <button
                                  type="button"
                                  className={cardBase}
                                  onClick={() => navigate(ticketDetailPath(ticket.id))}
                                  title="Clique para abrir e dar andamento"
                                  aria-label={`Abrir chamado ${formatTicketNumber(ticket.ticket_number)}`}
                                >
                                  <div className="flex items-center justify-between gap-2 mb-1">
                                    <span className="font-mono text-xs font-bold">{formatTicketNumber(ticket.ticket_number)}</span>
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
                                    <span className="font-mono text-xs font-bold">{formatTicketNumber(ticket.ticket_number)}</span>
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
                        })
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            </div>



          ) : (
            <div className="space-y-4">
              {/* Mobile: cards empilháveis (evita tabela quebrada e scroll horizontal) */}
              <div className="md:hidden space-y-2">
                {filteredTickets?.map((ticket: any) => {
                  const isClosed = ticket.status === 'fechado' || ticket.status === 'resolvido' || ticket.status === 'cancelado';
                  return (
                    <button
                      key={ticket.id}
                      type="button"
                      onClick={() => navigate(ticketDetailPath(ticket.id))}
                      className={`w-full text-left rounded-lg border bg-card p-3 shadow-sm active:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors ${stripeMap[ticket.status] || ''} ${isClosed ? 'opacity-70' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold">{formatTicketNumber(ticket.ticket_number)}</span>
                        <Badge className={statusMap[ticket.status]?.color}>
                          {statusMap[ticket.status]?.label || ticket.status}
                        </Badge>
                      </div>
                      <p className="font-medium text-sm mt-2 line-clamp-2">{ticket.title}</p>
                      <div className="flex flex-wrap items-center gap-2 mt-2 text-xs text-muted-foreground">
                        <span className={`px-2 py-0.5 rounded font-semibold ${priorityMap[ticket.priority]?.color || ""}`}>
                          {priorityMap[ticket.priority]?.label || ticket.priority}
                        </span>
                        <span className="truncate">
                          {ticket.ticket_categories?.name || "Sem categoria"}
                          {ticket.ticket_subcategories?.name ? ` • ${ticket.ticket_subcategories.name}` : ""}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-2">
                        Aberto em {format(new Date(ticket.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Desktop/tablet: tabela tradicional com colunas redimensionáveis, reordenáveis e cabeçalho fixo */}
              <div className="hidden md:block rounded-md border">
                <div
                  className="max-h-[70vh] overflow-auto"
                  role="region"
                  aria-label="Lista de chamados — role horizontal e verticalmente"
                  tabIndex={0}
                >
                  {(() => {
                    const cellPad = density === "compact" ? "py-1.5 px-2 text-xs" : "py-3 px-3 text-sm";
                    const iconBtn = "h-11 w-11 min-h-11 min-w-11";
                    const columnDefs: Record<string, {
                      label: string;
                      sortKey?: string;
                      headerClass?: string;
                      render: (ticket: any) => React.ReactNode;
                      cellClass?: string;
                    }> = {
                      number: {
                        label: "Número", sortKey: "ticket_number",
                        render: (t) => (
                          <span className="font-mono font-bold">{formatTicketNumber(t.ticket_number)}</span>
                        ),
                        cellClass: "whitespace-normal break-words align-top",
                      },
                      title: {
                        label: "Assunto", sortKey: "title",
                        render: (t) => (
                          <div className="font-medium whitespace-normal break-words hyphens-auto text-justify [text-align-last:left]">
                            {t.title}
                          </div>
                        ),
                        cellClass: "whitespace-normal break-words align-top",
                      },
                      category: {
                        label: "Categoria", sortKey: "category_id",
                        render: (t) => t.ticket_categories?.name || "Não definida",
                        cellClass: "whitespace-normal break-words hyphens-auto align-top text-justify [text-align-last:left]",
                      },
                      subcategory: {
                        label: "Subcategoria", sortKey: "subcategory_id",
                        render: (t) => t.ticket_subcategories?.name || "Não definida",
                        cellClass: "whitespace-normal break-words hyphens-auto align-top text-justify [text-align-last:left]",
                      },
                      priority: {
                        label: "Prioridade", sortKey: "priority",
                        render: (t) => (
                          <span className={`inline-block px-2 py-1 rounded text-xs font-semibold ${priorityMap[t.priority]?.color || ""}`}>
                            {priorityMap[t.priority]?.label || t.priority}
                          </span>
                        ),
                        cellClass: "whitespace-normal break-words align-top",
                      },
                      status: {
                        label: "Status", sortKey: "status",
                        render: (t) => (
                          <div className="flex flex-wrap items-center gap-1">
                            <Badge className={statusMap[t.status]?.color}>
                              {statusMap[t.status]?.label || t.status}
                            </Badge>
                            {t.status === 'fechado' && (t as any).solution && (
                              <span
                                title="Chamado fechado com resolução técnica"
                                className="inline-flex items-center justify-center h-5 w-5 rounded-full bg-emerald-100 text-emerald-700"
                              >
                                <Gem className="h-3 w-3" />
                              </span>
                            )}
                          </div>
                        ),
                        cellClass: "whitespace-normal break-words align-top",
                      },
                      created: {
                        label: "Abertura", sortKey: "created_at",
                        render: (t) => (
                          <div className="flex flex-col leading-tight text-muted-foreground">
                            <span>{format(new Date(t.created_at), "dd/MM/yyyy", { locale: ptBR })}</span>
                            <span className="text-xs text-muted-foreground/80 tabular-nums">
                              {format(new Date(t.created_at), "HH:mm", { locale: ptBR })}
                            </span>
                          </div>
                        ),
                        cellClass: "align-top",
                      },
                      actions: {
                        label: "Ações",
                        headerClass: "text-right",
                        render: (ticket) => (
                          <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                            <div className="hidden lg:flex items-center gap-1">
                              {ticket.status !== 'fechado' && ticket.status !== 'cancelado' && (
                                <Button
                                  variant="ghost" size="icon"
                                  className={`${iconBtn} text-blue-600 hover:text-blue-700 hover:bg-blue-50`}
                                  onClick={() => navigate(`/chamados/editar/${ticket.id}`)}
                                  aria-label={`Alterar chamado ${formatTicketNumber(ticket.ticket_number)}`}
                                  title="Alterar chamado"
                                >
                                  <Edit className="h-4 w-4" />
                                </Button>
                              )}
                              {role !== 'solicitante' && ticket.status !== 'fechado' && ticket.status !== 'resolvido' && ticket.status !== 'cancelado' && (
                                <Button
                                  variant="ghost" size="icon"
                                  className={`${iconBtn} text-green-600 hover:text-green-700 hover:bg-green-50`}
                                  onClick={() => { setCloseJustification(""); setCloseTarget({ id: ticket.id, number: ticket.ticket_number }); }}
                                  aria-label={`Fechar chamado ${formatTicketNumber(ticket.ticket_number)}`}
                                  title="Fechar Chamado"
                                >
                                  <CheckCircle2 className="h-4 w-4" />
                                </Button>
                              )}
                              {(ticket.status === 'resolvido' || ticket.status === 'fechado') && (
                                <Button
                                  variant="ghost" size="icon"
                                  className={`${iconBtn} ${canReopenTicket(ticket.resolved_at || ticket.closed_at) ? 'text-blue-600 hover:text-blue-700 hover:bg-blue-50' : 'text-gray-400 opacity-50 cursor-not-allowed'}`}
                                  onClick={() => {
                                    if (canReopenTicket(ticket.resolved_at || ticket.closed_at)) {
                                      setReopenReason("");
                                      setReopenTarget({ id: ticket.id, number: ticket.ticket_number });
                                    } else {
                                      toast.error("O prazo de 5 dias úteis expirou. Abra um novo chamado.");
                                    }
                                  }}
                                  aria-label={`Reabrir chamado ${formatTicketNumber(ticket.ticket_number)}`}
                                  title={canReopenTicket(ticket.resolved_at || ticket.closed_at) ? "Reabrir Chamado" : "Prazo de reabertura expirado"}
                                >
                                  <RefreshCw className={`h-4 w-4 ${reopenTicketMutation.isPending ? 'animate-spin' : ''}`} />
                                </Button>
                              )}
                              <Button
                                variant="ghost" size="icon"
                                className={`${iconBtn} text-destructive hover:text-red-700 hover:bg-red-50`}
                                onClick={() => {
                                  if (confirm("Tem certeza que deseja excluir este chamado?")) {
                                    deleteTicketMutation.mutate(ticket.id);
                                  }
                                }}
                                aria-label={`Excluir chamado ${formatTicketNumber(ticket.ticket_number)}`}
                                title="Excluir"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost" size="icon" className={iconBtn}
                                  aria-label={`Mais ações do chamado ${formatTicketNumber(ticket.ticket_number)}`}
                                >
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuItem onClick={() => navigate(ticketDetailPath(ticket.id))}>
                                  <Eye className="mr-2 h-4 w-4" /> Visualizar
                                </DropdownMenuItem>
                                {ticket.status !== 'fechado' && ticket.status !== 'cancelado' && (
                                  <DropdownMenuItem onClick={() => navigate(`/chamados/editar/${ticket.id}`)}>
                                    <Edit className="mr-2 h-4 w-4" /> Alterar
                                  </DropdownMenuItem>
                                )}
                                {role !== 'solicitante' && ticket.status !== 'fechado' && ticket.status !== 'resolvido' && ticket.status !== 'cancelado' && (
                                  <DropdownMenuItem
                                    className="text-green-600 focus:text-green-600 focus:bg-green-50"
                                    onClick={() => { setCloseJustification(""); setCloseTarget({ id: ticket.id, number: ticket.ticket_number }); }}
                                  >
                                    <CheckCircle2 className="mr-2 h-4 w-4" /> Fechar Chamado
                                  </DropdownMenuItem>
                                )}
                                {(ticket.status === 'resolvido' || ticket.status === 'fechado') && (
                                  <DropdownMenuItem
                                    className="text-blue-600 focus:text-blue-600 focus:bg-blue-50"
                                    onClick={() => { setReopenReason(""); setReopenTarget({ id: ticket.id, number: ticket.ticket_number }); }}
                                  >
                                    <RefreshCw className="mr-2 h-4 w-4" /> Reabrir Chamado
                                  </DropdownMenuItem>
                                )}
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive focus:bg-destructive/10"
                                  onClick={() => {
                                    if (confirm("Tem certeza que deseja excluir este chamado?")) {
                                      deleteTicketMutation.mutate(ticket.id);
                                    }
                                  }}
                                >
                                  <Trash2 className="mr-2 h-4 w-4" /> Excluir
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        ),
                        cellClass: "text-right align-top",
                      },
                    };
                    const totalWidth = columnOrder.reduce((a, k) => a + (widths[k] ?? 120), 0);
                    return (
                      <Table style={{ tableLayout: "fixed", width: "100%", minWidth: totalWidth }}>
                        <TableHeader className="sticky top-0 z-20 bg-background shadow-[0_1px_0_0_hsl(var(--border))]">
                          <TableRow>
                            {columnOrder.map((colKey, idx) => {
                              const def = columnDefs[colKey];
                              if (!def) return null;
                              return (
                                <ResizableTableHead
                                  key={colKey}
                                  columnKey={colKey}
                                  width={widths[colKey] ?? 120}
                                  onResize={setWidthLive}
                                  onCommit={setWidth}
                                  canResize={true}
                                  className={`${def.headerClass ?? ""} bg-background`}
                                  columnLabel={def.label}
                                  onClick={def.sortKey ? () => handleSort(def.sortKey!) : undefined}
                                  onMoveLeft={() => moveColumn(colKey, -1)}
                                  onMoveRight={() => moveColumn(colKey, 1)}
                                  canMoveLeft={idx > 0}
                                  canMoveRight={idx < columnOrder.length - 1}
                                >
                                  <div className="flex items-center gap-2">
                                    {def.label}
                                    {def.sortKey && <ArrowUpDown className="h-3 w-3 opacity-60" />}
                                  </div>
                                </ResizableTableHead>
                              );
                            })}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredTickets?.map((ticket) => {
                            const isClosed = ticket.status === 'fechado' || ticket.status === 'resolvido' || ticket.status === 'cancelado';
                            return (
                              <TableRow
                                key={ticket.id}
                                className={`cursor-pointer hover:bg-muted/50 focus-visible:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring transition-colors group align-top ${stripeMap[ticket.status] || ''} ${isClosed ? 'opacity-60 hover:opacity-100' : ''}`}
                                tabIndex={0}
                                role="button"
                                aria-label={`Abrir chamado ${formatTicketNumber(ticket.ticket_number)}`}
                                onClick={() => navigate(ticketDetailPath(ticket.id))}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    navigate(ticketDetailPath(ticket.id));
                                  }
                                }}
                              >
                                {columnOrder.map((colKey) => {
                                  const def = columnDefs[colKey];
                                  if (!def) return null;
                                  return (
                                    <TableCell
                                      key={colKey}
                                      className={`${cellPad} ${def.cellClass ?? ""}`}
                                    >
                                      {def.render(ticket)}
                                    </TableCell>
                                  );
                                })}
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    );
                  })()}
                </div>
              </div>

              <div className="flex items-center justify-between mt-4">
                <p className="text-sm text-muted-foreground">
                  Mostrando {tickets.length} de {totalCount} chamados
                </p>
                <div className="flex items-center gap-2">
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => handlePageChange(page - 1)}
                    disabled={page === 0}
                  >
                    Anterior
                  </Button>
                  <span className="text-sm font-medium">
                    Página {page + 1} de {totalPages || 1}
                  </span>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => handlePageChange(page + 1)}
                    disabled={page + 1 >= totalPages}
                  >
                    Próxima
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!closeTarget} onOpenChange={(open) => { if (!open) { setCloseTarget(null); setCloseJustification(""); } }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Fechar chamado {closeTarget?.number ? `#${formatTicketNumber(closeTarget.number)}` : ""}</DialogTitle>
            <DialogDescription>
              Informe a justificativa do fechamento (mínimo {MIN_CLOSE_JUSTIFICATION} caracteres). Ao confirmar, o chamado será fechado e um e-mail será enviado a todos os envolvidos (solicitante, técnico atribuído, comentadores e administradores).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-sm font-medium">
              Justificativa <span className="text-red-600">*</span>
            </label>
            <Textarea
              value={closeJustification}
              onChange={(e) => setCloseJustification(e.target.value)}
              placeholder="Descreva o motivo do fechamento e a solução aplicada..."
              rows={5}
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              {closeJustification.trim().length}/{MIN_CLOSE_JUSTIFICATION} caracteres mínimos
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => { setCloseTarget(null); setCloseJustification(""); }}
              disabled={closeTicketMutation.isPending}
            >
              Cancelar
            </Button>
            <Button
              onClick={() => {
                if (!closeTarget) return;
                closeTicketMutation.mutate({ id: closeTarget.id, justification: closeJustification });
              }}
              disabled={closeTicketMutation.isPending || closeJustification.trim().length < MIN_CLOSE_JUSTIFICATION}
            >
              {closeTicketMutation.isPending ? "Fechando..." : "Confirmar fechamento"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!reopenTarget} onOpenChange={(open) => { if (!open) { setReopenTarget(null); setReopenReason(""); } }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Reabrir chamado {reopenTarget?.number ? `#${formatTicketNumber(reopenTarget.number)}` : ""}</DialogTitle>
            <DialogDescription>
              Informe o motivo da reabertura (mínimo {MIN_CLOSE_JUSTIFICATION} caracteres). Ao confirmar, o chamado voltará para atendimento e um e-mail com o motivo será enviado a todos os envolvidos (solicitante, técnico atribuído, comentadores e administradores).
            </DialogDescription>
          </DialogHeader>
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
              {reopenReason.trim().length}/{MIN_CLOSE_JUSTIFICATION} caracteres mínimos
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => { setReopenTarget(null); setReopenReason(""); }}
              disabled={reopenTicketMutation.isPending}
            >
              Cancelar
            </Button>
            <Button
              onClick={() => {
                if (!reopenTarget) return;
                reopenTicketMutation.mutate({ id: reopenTarget.id, reason: reopenReason });
              }}
              disabled={reopenTicketMutation.isPending || reopenReason.trim().length < MIN_CLOSE_JUSTIFICATION}
            >
              {reopenTicketMutation.isPending ? "Reabrindo..." : "Confirmar reabertura"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
