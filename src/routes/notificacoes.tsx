import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Bell,
  Check,
  CheckCheck,
  Trash2,
  Search,
  Loader2,
  Inbox,
  ExternalLink,
  RefreshCw,
  MailOpen,
  Sparkles,
  LayoutList,
  FolderKanban,
} from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";

type Notification = {
  id: string;
  user_id: string;
  title: string;
  content: string | null;
  type_id: string | null;
  related_id: string | null;
  read_at: string | null;
  created_at: string;
};

type FilterStatus = "all" | "unread" | "read";
type GroupingMode = "flat" | "ticket";

// Tempo que o destaque laranja fica pausado após o clique simples (sem abrir).
// Após esse intervalo, a tarja volta a piscar discretamente até a mensagem ser aberta.
const REAPPLY_HIGHLIGHT_MS = 5 * 60 * 1000;

// Detecta usuários que preferem reduzir o movimento — Mídia query padrão WCAG.
function usePrefersReducedMotion(): boolean {
  const [prefers, setPrefers] = useState<boolean>(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e: MediaQueryListEvent) => setPrefers(e.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  return prefers;
}

export default function NotificacoesPage() {
  const navigate = useNavigate();
  const { user } = useCurrentUser();
  const reduceMotion = usePrefersReducedMotion();

  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<FilterStatus>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [grouping, setGrouping] = useState<GroupingMode>("flat");

  const [detail, setDetail] = useState<Notification | null>(null);
  const [confirmRead, setConfirmRead] = useState<boolean>(true);

  // IDs cujo destaque (piscar) foi pausado temporariamente com um clique simples
  const [tempDismissed, setTempDismissed] = useState<Set<string>>(new Set());
  // Timers para reaplicar o destaque após 5 minutos, indexados por id.
  const reapplyTimers = useRef<Record<string, number>>({});

  const fetchAll = async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("in_app_notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      setItems((data as Notification[]) || []);
    } catch (err: any) {
      console.error(err);
      toast.error("Falha ao carregar notificações", { description: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
    if (!user?.id) return;
    const channel = supabase
      .channel(`notificacoes_page:${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "in_app_notifications",
          filter: `user_id=eq.${user.id}`,
        },
        () => fetchAll(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Limpa todos os timers de reaplicação ao desmontar.
  useEffect(() => {
    return () => {
      Object.values(reapplyTimers.current).forEach((t) => window.clearTimeout(t));
      reapplyTimers.current = {};
    };
  }, []);

  const types = useMemo(() => {
    const s = new Set<string>();
    items.forEach((n) => n.type_id && s.add(n.type_id));
    return Array.from(s).sort();
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((n) => {
      if (status === "unread" && n.read_at) return false;
      if (status === "read" && !n.read_at) return false;
      if (typeFilter !== "all" && n.type_id !== typeFilter) return false;
      if (q) {
        const hay = `${n.title || ""} ${n.content || ""} ${n.type_id || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, search, status, typeFilter]);

  const unreadCount = items.filter((n) => !n.read_at).length;

  // Notificação mais recente ainda não lida — recebe o destaque discreto.
  const latestUnreadId = useMemo(() => {
    const unread = items
      .filter((n) => !n.read_at)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return unread[0]?.id ?? null;
  }, [items]);

  // Agrupa notificações filtradas por chamado relacionado (related_id).
  const groupedByTicket = useMemo(() => {
    const groups = new Map<string, { key: string; label: string; items: Notification[] }>();
    filtered.forEach((n) => {
      const key = n.related_id ?? "__sem_chamado__";
      const label = n.related_id
        ? `Chamado ${String(n.related_id).slice(0, 8)}`
        : "Outras notificações";
      if (!groups.has(key)) groups.set(key, { key, label, items: [] });
      groups.get(key)!.items.push(n);
    });
    // Ordena grupos: primeiro os com chamado, mais recentes primeiro.
    return Array.from(groups.values()).sort((a, b) => {
      if (a.key === "__sem_chamado__") return 1;
      if (b.key === "__sem_chamado__") return -1;
      const aMax = Math.max(...a.items.map((i) => new Date(i.created_at).getTime()));
      const bMax = Math.max(...b.items.map((i) => new Date(i.created_at).getTime()));
      return bMax - aMax;
    });
  }, [filtered]);

  const markAsRead = async (id: string) => {
    const { error } = await supabase
      .from("in_app_notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id);
    if (error) return toast.error("Erro ao marcar como lida");
    setItems((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)),
    );
    // Cancela qualquer timer pendente de reaplicação.
    if (reapplyTimers.current[id]) {
      window.clearTimeout(reapplyTimers.current[id]);
      delete reapplyTimers.current[id];
    }
    setTempDismissed((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const markAllRead = async () => {
    if (!user?.id) return;
    const { error } = await supabase
      .from("in_app_notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .is("read_at", null);
    if (error) return toast.error("Erro ao marcar todas como lidas");
    toast.success("Todas as notificações foram marcadas como lidas");
    fetchAll();
  };

  const removeOne = async (id: string) => {
    const { error } = await supabase.from("in_app_notifications").delete().eq("id", id);
    if (error) return toast.error("Erro ao excluir notificação");
    setItems((prev) => prev.filter((n) => n.id !== id));
  };

  // Clique simples na linha: pausa o destaque por 5 minutos.
  // Após esse período, se ainda não tiver sido aberta, o destaque volta.
  const handleRowClick = (n: Notification) => {
    if (n.id !== latestUnreadId || n.read_at) return;
    setTempDismissed((prev) => {
      const next = new Set(prev);
      next.add(n.id);
      return next;
    });
    if (reapplyTimers.current[n.id]) {
      window.clearTimeout(reapplyTimers.current[n.id]);
    }
    reapplyTimers.current[n.id] = window.setTimeout(() => {
      setTempDismissed((prev) => {
        if (!prev.has(n.id)) return prev;
        const next = new Set(prev);
        next.delete(n.id);
        return next;
      });
      delete reapplyTimers.current[n.id];
    }, REAPPLY_HIGHLIGHT_MS);
  };

  // Abrir mensagem: exibe o conteúdo completo. A marcação como lida é confirmada
  // explicitamente pelo usuário no rodapé do popup, garantindo atualização do contador
  // e do destaque no backend de forma intencional.
  const openMessage = (n: Notification) => {
    setDetail(n);
    setConfirmRead(true);
  };

  const closeDetail = async () => {
    if (detail && confirmRead && !detail.read_at) {
      await markAsRead(detail.id);
    }
    setDetail(null);
  };

  const openRelated = (n: Notification) => {
    if (!n.read_at) markAsRead(n.id);
    if (n.related_id) {
      navigate(`/chamados/${n.related_id}`);
    }
  };

  const renderRow = (n: Notification) => {
    const isUnread = !n.read_at;
    const isLatestUnread =
      isUnread && n.id === latestUnreadId && !tempDismissed.has(n.id);
    // Alternativa acessível sem animação: borda mais grossa, ícone e contraste reforçado.
    const highlightClass = isLatestUnread
      ? reduceMotion
        ? "border-l-4 border-orange-500 bg-orange-100/70 dark:bg-orange-500/10"
        : "border-l-4 border-orange-400 bg-orange-50/60 dark:bg-orange-500/5 animate-pulse"
      : "";

    return (
      <li
        key={n.id}
        onClick={() => handleRowClick(n)}
        className={`p-5 group transition-colors hover:bg-muted/40 cursor-pointer ${
          isUnread ? "bg-primary/5" : ""
        } ${highlightClass}`}
      >
        <div className="flex items-start gap-4">
          <div
            className={`mt-1.5 h-2.5 w-2.5 rounded-full shrink-0 ${
              isUnread
                ? reduceMotion
                  ? "bg-red-600 shadow-[0_0_8px_rgba(220,38,38,0.6)]"
                  : "bg-red-600 animate-pulse shadow-[0_0_8px_rgba(220,38,38,0.6)]"
                : "bg-muted-foreground/30"
            }`}
            aria-hidden="true"
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {isLatestUnread && (
                <Sparkles
                  className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400"
                  aria-label="Nova notificação destacada"
                />
              )}
              <h3
                className={`text-sm font-bold ${
                  isUnread ? "text-foreground" : "text-muted-foreground"
                }`}
              >
                {n.title}
              </h3>
              {n.type_id && (
                <Badge variant="secondary" className="text-[10px]">
                  {n.type_id}
                </Badge>
              )}
              {isUnread && (
                <Badge className="text-[10px] bg-red-600 hover:bg-red-600">Nova</Badge>
              )}
              {isLatestUnread && (
                <Badge
                  variant="outline"
                  className="text-[10px] border-orange-500 text-orange-700 dark:text-orange-300"
                >
                  Mais recente
                </Badge>
              )}
            </div>
            {n.content && (
              <p className="text-sm text-muted-foreground mt-1 leading-relaxed line-clamp-2">
                {n.content}
              </p>
            )}
            <div className="flex items-center gap-3 mt-3 text-xs text-muted-foreground">
              <span title={format(new Date(n.created_at), "dd/MM/yyyy HH:mm")}>
                {formatDistanceToNow(new Date(n.created_at), {
                  addSuffix: true,
                  locale: ptBR,
                })}
              </span>
              {n.read_at && (
                <span>· Lida em {format(new Date(n.read_at), "dd/MM HH:mm")}</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
            <Button
              size="sm"
              variant="outline"
              onClick={() => openMessage(n)}
              title="Abrir mensagem"
            >
              <MailOpen className="h-3.5 w-3.5 mr-1" />
              Abrir
            </Button>
            {n.related_id && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => openRelated(n)}
                title="Abrir chamado relacionado"
                aria-label="Abrir chamado relacionado"
              >
                <ExternalLink className="h-4 w-4" />
              </Button>
            )}
            {isUnread && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => markAsRead(n.id)}
                title="Marcar como lida"
                aria-label="Marcar como lida"
              >
                <Check className="h-4 w-4" />
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => removeOne(n.id)}
              className="text-muted-foreground hover:text-destructive"
              title="Excluir"
              aria-label="Excluir notificação"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </li>
    );
  };

  return (
    <div className="container mx-auto p-6 space-y-6 max-w-6xl">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center">
            <Bell className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight">Central de Notificações</h1>
            <p className="text-sm text-muted-foreground">
              {items.length} total · {unreadCount} não lidas
              {reduceMotion && " · modo sem animação"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={fetchAll} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
          <Button onClick={markAllRead} disabled={unreadCount === 0}>
            <CheckCheck className="h-4 w-4 mr-2" />
            Marcar todas como lidas
          </Button>
        </div>
      </div>

      <Card className="p-4">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por título, conteúdo ou tipo..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
              aria-label="Buscar notificações"
            />
          </div>
          <Select value={status} onValueChange={(v: FilterStatus) => setStatus(v)}>
            <SelectTrigger className="w-[180px]" aria-label="Filtrar por status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas</SelectItem>
              <SelectItem value="unread">Apenas não lidas</SelectItem>
              <SelectItem value="read">Apenas lidas</SelectItem>
            </SelectContent>
          </Select>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-[200px]" aria-label="Filtrar por tipo">
              <SelectValue placeholder="Tipo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os tipos</SelectItem>
              {types.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={grouping} onValueChange={(v: GroupingMode) => setGrouping(v)}>
            <SelectTrigger className="w-[200px]" aria-label="Modo de agrupamento">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="flat">
                <span className="flex items-center gap-2">
                  <LayoutList className="h-4 w-4" /> Lista única
                </span>
              </SelectItem>
              <SelectItem value="ticket">
                <span className="flex items-center gap-2">
                  <FolderKanban className="h-4 w-4" /> Agrupar por chamado
                </span>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
            <Inbox className="h-12 w-12 mb-3 opacity-40" />
            <p className="text-sm font-medium">Nenhuma notificação encontrada</p>
          </div>
        ) : (
          <ScrollArea className="h-[65vh]">
            {grouping === "flat" ? (
              <ul className="divide-y">{filtered.map(renderRow)}</ul>
            ) : (
              <div className="divide-y">
                {groupedByTicket.map((g) => {
                  const unreadInGroup = g.items.filter((i) => !i.read_at).length;
                  return (
                    <section key={g.key}>
                      <header className="sticky top-0 z-10 bg-muted/70 backdrop-blur px-5 py-2.5 flex items-center justify-between border-b">
                        <div className="flex items-center gap-2">
                          <FolderKanban className="h-4 w-4 text-primary" />
                          <h2 className="text-xs font-bold uppercase tracking-wider">
                            {g.label}
                          </h2>
                          <Badge variant="secondary" className="text-[10px]">
                            {g.items.length}
                          </Badge>
                          {unreadInGroup > 0 && (
                            <Badge className="text-[10px] bg-red-600 hover:bg-red-600">
                              {unreadInGroup} não lida{unreadInGroup > 1 ? "s" : ""}
                            </Badge>
                          )}
                        </div>
                        {g.key !== "__sem_chamado__" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => navigate(`/chamados/${g.key}`)}
                            className="h-7 text-xs"
                          >
                            Abrir chamado
                            <ExternalLink className="h-3 w-3 ml-1" />
                          </Button>
                        )}
                      </header>
                      <ul className="divide-y">{g.items.map(renderRow)}</ul>
                    </section>
                  );
                })}
              </div>
            )}
          </ScrollArea>
        )}
      </Card>

      <Dialog
        open={!!detail}
        onOpenChange={(o) => {
          if (!o) closeDetail();
        }}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="pr-8">{detail?.title}</DialogTitle>
            <DialogDescription>
              {detail
                ? format(new Date(detail.created_at), "dd/MM/yyyy 'às' HH:mm", {
                    locale: ptBR,
                  })
                : ""}
              {detail?.type_id ? ` · ${detail.type_id}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="text-sm leading-relaxed whitespace-pre-wrap text-foreground/90 max-h-[50vh] overflow-y-auto">
            {detail?.content || "Sem conteúdo adicional."}
          </div>

          {detail && !detail.read_at && (
            <label className="flex items-start gap-2 text-xs text-muted-foreground border-t pt-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={confirmRead}
                onChange={(e) => setConfirmRead(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-primary"
              />
              <span>
                Marcar como lida ao fechar — o contador e o destaque serão atualizados
                imediatamente no servidor.
              </span>
            </label>
          )}

          <DialogFooter>
            {detail?.related_id && (
              <Button
                variant="outline"
                onClick={() => {
                  if (detail) openRelated(detail);
                  setDetail(null);
                }}
              >
                <ExternalLink className="h-4 w-4 mr-2" />
                Abrir chamado
              </Button>
            )}
            <Button onClick={closeDetail}>
              {detail && !detail.read_at && confirmRead ? "Marcar como lida e fechar" : "Fechar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
