import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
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
import { 
  Plus, 
  Search, 
  Filter, 
  MoreVertical, 
  Eye,
  Clock,
  Ticket,
  Bot,
  ArrowUpDown,
  CheckCircle2,
  Trash2,
  Edit,
  RefreshCw,
  History
} from "lucide-react";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { useCurrentUser } from "@/hooks/use-current-user";
import { showSystemMessage } from "@/lib/system-messages";

import { canReopenTicket } from "@/utils/businessDays";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, role } = useCurrentUser();
  
  const [searchTerm, setSearchTerm] = useState(searchParam || "");
  const [sortField, setSortField] = useState<string>(sortFieldParam || "created_at");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">(sortDirectionParam || "desc");

  useEffect(() => {
    const channel = supabase
      .channel("tickets-realtime")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tickets",
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["tickets"] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);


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
    updateFilters({ search: val });
  };

  const handleSort = (field: string) => {
    const newDir = sortField === field && sortDirection === "asc" ? "desc" : "asc";
    setSortField(field);
    setSortDirection(newDir);
    updateFilters({ sortField: field, sortDirection: newDir });
  };

  const [page, setPage] = useState(0);
  const pageSize = 20;

  const { data: ticketsData, isLoading } = useQuery({
    queryKey: ["tickets", searchTerm, sortField, sortDirection, page],
    queryFn: async () => {
      // Primeiro verificar se há avaliações pendentes
      let hasPending = false;
      if (role === 'solicitante' && user) {
        const { data: pendingData } = await supabase
          .from("tickets")
          .select("id")
          .eq("user_id", user.id)
          .eq("status", "resolvido")
          .is("rating", null) // Corrigido de evaluation_rating para rating
          .limit(1);
        hasPending = !!pendingData && pendingData.length > 0;
      }

      let query = supabase
        .from("tickets")
        .select(`
          *,
          profiles!tickets_user_id_fkey (full_name),
          ticket_categories (name)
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

      query = query
        .order(sortField, { ascending: sortDirection === "asc" })
        .range(page * pageSize, (page + 1) * pageSize - 1);

      const { data, error, count } = await query;

      if (error) throw error;
      return { data, count };
    },
  });

  const tickets = ticketsData?.data ?? [];
  const totalCount = ticketsData?.count ?? 0;
  const totalPages = Math.ceil(totalCount / pageSize);

  const deleteTicketMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("tickets").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tickets"] });
      toast.success("Chamado excluído com sucesso");
    },
    onError: (error: any) => {
      toast.error("Erro ao excluir chamado: " + error.message);
    },
  });

  const closeTicketMutation = useMutation({
    mutationFn: async (id: string) => {
      const { data: ticket } = await supabase.from("tickets").select("*").eq("id", id).single();
      
      const { error } = await supabase
        .from("tickets")
        .update({ 
          status: "resolvido", 
          resolved_at: new Date().toISOString() 
        })
        .eq("id", id);
      
      if (error) throw error;

      // Registrar no histórico
      await supabase.from("ticket_history").insert({
        ticket_id: id,
        action: "resolvido",
        details: "Chamado marcado como resolvido.",
        actor_id: user?.id
      });

      // Notificar o usuário
      if (ticket) {
        await supabase.from("notifications").insert({
          user_id: ticket.user_id,
          title: "Chamado Resolvido",
          body: `Seu chamado ${ticket.ticket_number} foi resolvido. Por favor, avalie o atendimento.`,
          link: `/chamados/${ticket.id}`

        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tickets"] });
      toast.success("Chamado resolvido com sucesso");
    },
    onError: (error: any) => {
      toast.error("Erro ao fechar chamado: " + error.message);
    },
  });

  const reopenTicketMutation = useMutation({
    mutationFn: async (id: string) => {
      const { data: ticket } = await supabase.from("tickets").select("*").eq("id", id).single();
      
      if (!canReopenTicket(ticket?.resolved_at || ticket?.closed_at)) {
        throw new Error("O prazo máximo de 5 dias úteis para reabertura expirou. Por favor, abra um novo chamado.");
      }

      const { error } = await supabase
        .from("tickets")
        .update({ 
          status: ticket?.assigned_to ? "em_atendimento" : "novo",
          resolved_at: null,
          closed_at: null
        })
        .eq("id", id);
      if (error) throw error;

      // Notificar o técnico se houver um atribuído
      if (ticket?.assigned_to) {
        await supabase.from("notifications").insert({
          user_id: ticket.assigned_to,
          title: "Chamado Reaberto",
          body: `O usuário reabriu o chamado ${ticket.ticket_number}.`,
          link: `/chamados/${ticket.id}`
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tickets"] });
      toast.success("Chamado reaberto com sucesso!");
    },
    onError: (error: any) => {
      toast.error("Erro ao reabrir chamado: " + error.message);
    },
  });

  const getSortValue = (ticket: any, field: string) => {
    switch (field) {
      case "ticket_number": return ticket.ticket_number;
      case "title": return ticket.title;
      case "category": return ticket.ticket_categories?.name || "";
      case "priority": return ticket.priority;
      case "status": return ticket.status;
      case "created_at": return new Date(ticket.created_at).getTime();
      case "actions": return ticket.id;
      default: return "";
    }
  };

  const sortedTickets = tickets ? [...tickets].sort((a, b) => {
    const valA = getSortValue(a, sortField);
    const valB = getSortValue(b, sortField);
    
    if (valA < valB) return sortDirection === "asc" ? -1 : 1;
    if (valA > valB) return sortDirection === "asc" ? 1 : -1;
    return 0;
  }) : [];

  const filteredTickets = sortedTickets?.filter((ticket) => 
    ticket.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    ticket.ticket_number.toLowerCase().includes(searchTerm.toLowerCase())
  );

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
            <div className="flex items-center gap-2 w-full md:w-auto">
              <Button variant="outline" size="sm">
                <Filter className="mr-2 h-4 w-4" /> Filtros
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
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
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[120px] cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => handleSort("ticket_number")}>
                      <div className="flex items-center gap-2">
                        Número <ArrowUpDown className="h-3 w-3" />
                      </div>
                    </TableHead>
                    <TableHead className="cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => handleSort("title")}>
                      <div className="flex items-center gap-2">
                        Assunto <ArrowUpDown className="h-3 w-3" />
                      </div>
                    </TableHead>
                    <TableHead className="cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => handleSort("category")}>
                      <div className="flex items-center gap-2">
                        Categoria <ArrowUpDown className="h-3 w-3" />
                      </div>
                    </TableHead>
                    <TableHead className="cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => handleSort("priority")}>
                      <div className="flex items-center gap-2">
                        Prioridade <ArrowUpDown className="h-3 w-3" />
                      </div>
                    </TableHead>
                    <TableHead className="cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => handleSort("status")}>
                      <div className="flex items-center gap-2">
                        Status <ArrowUpDown className="h-3 w-3" />
                      </div>
                    </TableHead>
                    <TableHead className="cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => handleSort("created_at")}>
                      <div className="flex items-center gap-2">
                        Abertura <ArrowUpDown className="h-3 w-3" />
                      </div>
                    </TableHead>
                    <TableHead className="text-right cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => handleSort("actions")}>
                      <div className="flex items-center justify-end gap-2">
                        Ações <ArrowUpDown className="h-3 w-3" />
                      </div>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTickets?.map((ticket) => {
                    const isClosed = ticket.status === 'fechado' || ticket.status === 'resolvido' || ticket.status === 'cancelado';
                    const closedLabel = ticket.status === 'fechado'
                      ? 'Chamado FECHADO'
                      : ticket.status === 'resolvido'
                      ? 'Chamado RESOLVIDO — aguardando avaliação'
                      : 'Chamado CANCELADO';
                    return (
                    <TableRow
                      key={ticket.id}
                      className={`cursor-pointer hover:bg-muted/50 transition-colors group ${isClosed ? 'opacity-50 hover:opacity-100' : ''}`}
                      onClick={() => navigate(`/chamados/${ticket.id}`)}
                      title={isClosed ? closedLabel : undefined}
                    >
                      <TableCell className="font-mono text-xs font-bold">
                        {ticket.ticket_number}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium truncate max-w-[200px] lg:max-w-md">
                          {ticket.title}
                          {isClosed && (
                            <span className="ml-2 inline-block text-[10px] font-bold uppercase text-muted-foreground border border-muted-foreground/30 rounded px-1.5 py-0.5 align-middle">
                              {ticket.status === 'fechado' ? 'Fechado' : ticket.status === 'resolvido' ? 'Resolvido' : 'Cancelado'}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {ticket.ticket_categories?.name || "Não definida"}
                      </TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded text-xs font-semibold ${priorityMap[ticket.priority]?.color || ""}`}>
                          {priorityMap[ticket.priority]?.label || ticket.priority}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge className={statusMap[ticket.status]?.color}>
                          {statusMap[ticket.status]?.label || ticket.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {format(new Date(ticket.created_at), "dd/MM/yyyy", { locale: ptBR })}
                      </TableCell>

                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-2">
                          <div className="hidden lg:flex items-center gap-1">
                            {ticket.status !== 'fechado' && ticket.status !== 'cancelado' && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                                onClick={() => navigate(`/chamados/editar/${ticket.id}`)}
                                title="Alterar chamado"
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                            )}
                            {ticket.status !== 'fechado' && ticket.status !== 'cancelado' && (
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-8 w-8 text-green-600 hover:text-green-700 hover:bg-green-50"
                                onClick={() => closeTicketMutation.mutate(ticket.id)}
                                title="Fechar Chamado"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </Button>
                            )}
                            {(ticket.status === 'resolvido' || ticket.status === 'fechado') && (
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className={`h-8 w-8 ${canReopenTicket(ticket.resolved_at || ticket.closed_at) ? 'text-blue-600 hover:text-blue-700 hover:bg-blue-50' : 'text-gray-400 opacity-50 cursor-not-allowed'}`}
                                onClick={() => {
                                  if (canReopenTicket(ticket.resolved_at || ticket.closed_at)) {
                                    reopenTicketMutation.mutate(ticket.id);
                                  } else {
                                    toast.error("O prazo de 5 dias úteis expirou. Abra um novo chamado.");
                                  }
                                }}
                                title={canReopenTicket(ticket.resolved_at || ticket.closed_at) ? "Reabrir Chamado" : "Prazo de reabertura expirado"}
                              >
                                <RefreshCw className={`h-4 w-4 ${reopenTicketMutation.isPending ? 'animate-spin' : ''}`} />
                              </Button>
                            )}
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              className="h-8 w-8 text-destructive hover:text-red-700 hover:bg-red-50"
                              onClick={() => {
                                if (confirm("Tem certeza que deseja excluir este chamado?")) {
                                  deleteTicketMutation.mutate(ticket.id);
                                }
                              }}
                              title="Excluir"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8">
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              <DropdownMenuItem onClick={() => navigate(`/chamados/${ticket.id}`)}>
                                <Eye className="mr-2 h-4 w-4" /> Visualizar
                              </DropdownMenuItem>
                              {ticket.status !== 'fechado' && ticket.status !== 'cancelado' && (
                                <DropdownMenuItem onClick={() => navigate(`/chamados/editar/${ticket.id}`)}>
                                  <Edit className="mr-2 h-4 w-4" /> Alterar
                                </DropdownMenuItem>
                              )}
                              {ticket.status !== 'fechado' && ticket.status !== 'cancelado' && (
                                <DropdownMenuItem 
                                  className="text-green-600 focus:text-green-600 focus:bg-green-50"
                                  onClick={() => closeTicketMutation.mutate(ticket.id)}
                                >
                                  <CheckCircle2 className="mr-2 h-4 w-4" /> Fechar Chamado
                                </DropdownMenuItem>
                                )}
                               {(ticket.status === 'resolvido' || ticket.status === 'fechado') && (
                                 <DropdownMenuItem 
                                   className="text-blue-600 focus:text-blue-600 focus:bg-blue-50"
                                   onClick={() => reopenTicketMutation.mutate(ticket.id)}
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
                      </TableCell>
                    </TableRow>
                  );
                  })}

                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
