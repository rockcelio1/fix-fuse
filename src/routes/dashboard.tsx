import { useNavigate } from "react-router-dom";
import * as LucideIcons from "lucide-react";
import { useIsFetching, useIsMutating } from "@tanstack/react-query";
import { HelpTooltip } from "@/components/HelpTooltip";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useSystemSettings } from "@/hooks/use-system-settings";
import { DashboardFilters, getPeriodRange, type DashboardPeriod } from "@/components/dashboard/DashboardFilters";
import { SLAIndicators } from "@/components/dashboard/SLAIndicators";
import { DashboardAuditLog } from "@/components/dashboard/DashboardAuditLog";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  Ticket, 
  Clock, 
  CheckCircle2, 
  AlertCircle,
  Plus, 
  ArrowRight, 
  Sparkles, 
  Zap, 
  Star,
  RefreshCw
} from "lucide-react";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  PieChart, 
  Pie, 
  Cell, 
  AreaChart, 
  Area
} from "recharts";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { motion } from "framer-motion";
import facomLogo from "@/assets/logo-facom-transparent.png";
import { JarvisIcon } from "@/components/JarvisIcon";
import { BrasiliaClock } from "@/components/BrasiliaClock";
import { computeDashboardFingerprint } from "@/lib/dashboard-cache";
import { SpamWarningModal } from "@/components/SpamWarningModal";


export default function DashboardComponent() {
  const { welcomeSettings } = useSystemSettings();
  const isFetching = useIsFetching();
  const isMutating = useIsMutating();
  const processingCount = isFetching + isMutating;
  const duration = processingCount === 0 ? 8 : Math.max(0.4, 4 / (1 + processingCount));
  const [showFlash, setShowFlash] = useState(false);

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1
    }
  }
};

const item = {
  hidden: { y: 20, opacity: 0 },
  show: { y: 0, opacity: 1 }
};

  const navigate = useNavigate();
  const { user, role } = useCurrentUser();
  const [recentTickets, setRecentTickets] = useState<any[]>([]);
  const [allTickets, setAllTickets] = useState<any[]>([]);
  const [evaluations, setEvaluations] = useState<any[]>([]);
  const [pendingEvalTicketId, setPendingEvalTicketId] = useState<string | null>(null);
  const [stats, setStats] = useState({
    total: 0,
    open: 0,
    closed: 0,
    late: 0,
    evaluations: 0,
    averageRating: 0
  });
  const [loading, setLoading] = useState(true);
  // Etapa 4 — carregamento progressivo:
  // `loading` controla os cards de stats (queries rápidas head-count).
  // `chartsLoading` controla os gráficos (query pesada com lista completa).
  const [chartsLoading, setChartsLoading] = useState(true);

  // Etapa 5 — filtros de período (7/30/90 dias ou intervalo personalizado).
  // Aplicados em memória sobre `allTickets` para alimentar SLA e gráficos.
  const [period, setPeriod] = useState<DashboardPeriod>({ kind: "preset", days: 30 });
  const filteredTickets = useMemo(() => {
    const { from, to } = getPeriodRange(period);
    const fromTs = from.getTime();
    const toTs = to.getTime();
    return allTickets.filter((t: any) => {
      const ts = new Date(t.created_at).getTime();
      return ts >= fromTs && ts <= toTs;
    });
  }, [allTickets, period]);

  // Cache de "fingerprint" do último resultado processado.
  // Quando o Realtime dispara fetchData() mas o resultado é idêntico ao anterior
  // (ex.: evento de outro escopo, update sem mudança visível para o usuário atual),
  // pulamos o setState para preservar render, rolagem e estado da página.
  const dataFingerprintRef = useRef<string>("");
  const lastFetchAtRef = useRef<number>(0);

  const fetchData = async (trigger: string = "manual") => {
    if (!user) return;

    const startedAt = performance.now();
    const isStaff = role === 'administrador' || role === 'coordenador' || role === 'tecnico';

    // ----- Phase A: stats rápidos (head-counts) — cards aparecem primeiro -----
    const OPEN_STATUSES = ["novo", "triagem", "atribuido", "em_atendimento", "aguardando_solicitante", "aguardando_fornecedor"] as const;
    const CLOSED_STATUSES = ["fechado", "resolvido"] as const;

    const buildCount = (statuses?: readonly typeof OPEN_STATUSES[number][] | readonly typeof CLOSED_STATUSES[number][]) => {
      let q = supabase
        .from("tickets")
        .select("id", { count: "exact", head: true });
      if (!isStaff) q = q.eq("user_id", user.id);
      if (statuses && statuses.length) q = q.in("status", statuses as any);
      return q;
    };

    (async () => {
      try {
        const [totalRes, openRes, closedRes, evalsCountRes] = await Promise.all([
          buildCount(),
          buildCount(OPEN_STATUSES),
          buildCount(CLOSED_STATUSES),
          (() => {
            let q = supabase.from("ticket_evaluations").select("rating", { count: "exact" });
            if (!isStaff) q = q.eq("user_id", user.id);
            return q;
          })(),
        ]);
        const evalsData = evalsCountRes.data || [];
        const avgRating = evalsData.length
          ? evalsData.reduce((a: number, c: any) => a + (c.rating || 0), 0) / evalsData.length
          : 0;
        setStats({
          total: totalRes.count ?? 0,
          open: openRes.count ?? 0,
          closed: closedRes.count ?? 0,
          late: 0,
          evaluations: evalsCountRes.count ?? evalsData.length,
          averageRating: Number(avgRating.toFixed(1)),
        });
        console.info(
          `[dashboard-rt] stats prontos · trigger="${trigger}" · ${(performance.now() - startedAt).toFixed(0)}ms`,
        );
      } catch (err) {
        console.error("[dashboard] erro em stats rápidos:", err);
      } finally {
        setLoading(false);
      }
    })();

    // ----- Phase B: dados pesados para gráficos -----
    try {
      let ticketsQuery = supabase
        .from("tickets")
        .select("status, created_at, title, ticket_number, id, user_id, response_due_at, resolution_due_at, first_response_at, resolved_at, closed_at, ticket_categories(name)")
        .order("created_at", { ascending: false })
        .limit(isStaff ? 500 : 100);

      let evaluationsQuery = supabase.from("ticket_evaluations").select("rating, user_id");

      if (!isStaff) {
        ticketsQuery = ticketsQuery.eq("user_id", user.id);
        evaluationsQuery = evaluationsQuery.eq("user_id", user.id);
      }

      const [ticketsRes, evalsRes] = await Promise.all([ticketsQuery, evaluationsQuery]);

      if (ticketsRes.error) {
        console.error("[dashboard] erro ao carregar tickets:", ticketsRes.error);
        return;
      }
      const tickets = ticketsRes.data || [];
      const evals = evalsRes.data || [];

      // Fingerprint do conjunto pesado — cache de render.
      const fingerprint = computeDashboardFingerprint(tickets as any, evals as any);
      if (fingerprint === dataFingerprintRef.current) {
        console.info(
          `[dashboard-rt] cache-hit (charts) · trigger="${trigger}" · ${(performance.now() - startedAt).toFixed(0)}ms`,
        );
        return;
      }
      dataFingerprintRef.current = fingerprint;
      lastFetchAtRef.current = Date.now();

      setAllTickets(tickets);
      setEvaluations(evals);
      setRecentTickets((isStaff ? tickets : tickets.filter((t: any) => t.user_id === user.id)).slice(0, 5));

      console.info(
        `[dashboard-rt] charts prontos · trigger="${trigger}" · tickets=${tickets.length} evals=${evals.length} (${(performance.now() - startedAt).toFixed(0)}ms)`,
      );
    } catch (err) {
      console.error("[dashboard] exceção em fetchData (charts):", err);
    } finally {
      setChartsLoading(false);
    }
  };

  // Verifica se o solicitante tem chamado fechado/resolvido sem avaliação.
  // O botão "Avaliar Chamado" aparece somente quando existir pendência.
  useEffect(() => {
    if (!user) return;
    const checkPending = async () => {
      const { data } = await supabase
        .from("tickets")
        .select("id, ticket_evaluations(id)")
        .eq("user_id", user.id)
        .in("status", ["resolvido", "fechado"])
        .order("closed_at", { ascending: false, nullsFirst: false })
        .order("resolved_at", { ascending: false, nullsFirst: false });
      const pending = (data || []).find(
        (t: any) => !t.ticket_evaluations || t.ticket_evaluations.length === 0,
      );
      setPendingEvalTicketId(pending?.id || null);
    };
    checkPending();
    const ch = supabase
      .channel("dash-pending-eval-" + user.id)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "ticket_evaluations", filter: `user_id=eq.${user.id}` },
        () => checkPending(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "tickets", filter: `user_id=eq.${user.id}` },
        () => checkPending(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [user]);

  useEffect(() => {
    // Flash visual (somente animação, NÃO recarrega dados).
    const flashInterval = setInterval(() => {
      setShowFlash(true);
      setTimeout(() => setShowFlash(false), 4000);
    }, 41 * 1000);

    if (!user) {
      return () => clearInterval(flashInterval);
    }

    const isStaff = role === 'administrador' || role === 'coordenador' || role === 'tecnico';
    const scope = isStaff ? 'staff' : 'solicitante';

    // Listeners do Realtime escopados por perfil:
    // - Solicitante recebe apenas eventos dos próprios tickets/avaliações (filter user_id=eq.<id>)
    // - Staff (admin/coordenador/técnico) recebe todos os eventos do escopo público
    const channel = supabase.channel(`dashboard-realtime-${scope}-${user.id}`);

    const handleEvent = (table: string) => (payload: any) => {
      const rowId =
        (payload?.new && (payload.new as any).id) ||
        (payload?.old && (payload.old as any).id) ||
        'n/a';
      console.info(
        `[dashboard-rt] evento recebido · table="${table}" · type="${payload?.eventType}" · scope="${scope}" · role="${role}" · row=${rowId} → disparando fetchData`,
      );
      fetchData(`realtime:${table}:${payload?.eventType}`);
    };

    if (isStaff) {
      channel
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, handleEvent('tickets'))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'ticket_evaluations' }, handleEvent('ticket_evaluations'));
    } else {
      channel
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'tickets', filter: `user_id=eq.${user.id}` },
          handleEvent('tickets'),
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'ticket_evaluations', filter: `user_id=eq.${user.id}` },
          handleEvent('ticket_evaluations'),
        );
    }

    channel.subscribe((status) => {
      console.info(`[dashboard-rt] canal "${channel.topic}" status="${status}" · scope="${scope}"`);
    });

    // Carregamento inicial + boas-vindas (uma vez por sessão).
    fetchData('initial-mount');

    if (welcomeSettings.is_enabled) {
      const hasWelcomed = sessionStorage.getItem(`welcome_${user.id}`);
      if (!hasWelcomed) {
        import("@/lib/system-messages").then(({ showSystemMessage }) => {
          showSystemMessage({
            title: welcomeSettings.title.replace('{name}', user.full_name || user.email),
            description: welcomeSettings.description,
            type: "info",
            animation: "zoom",
          });
          sessionStorage.setItem(`welcome_${user.id}`, "true");
          supabase
            .from("profiles")
            .update({ last_welcome_viewed_at: new Date().toISOString() })
            .eq("id", user.id)
            .then();
        });
      }
    }

    return () => {
      clearInterval(flashInterval);
      supabase.removeChannel(channel);
      console.info(`[dashboard-rt] canal "${channel.topic}" removido (cleanup)`);
    };
  }, [user?.id, role]);

  const getWeeklyData = () => {
    const days = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sab"];
    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      const count = filteredTickets.filter(t => {
        const ticketDate = new Date(t.created_at);
        return ticketDate.getDate() === d.getDate() && 
               ticketDate.getMonth() === d.getMonth() &&
               ticketDate.getFullYear() === d.getFullYear();
      }).length;
      return { name: days[d.getDay()], chamados: count };
    });
    return last7Days;
  };

  const getPieData = () => {
    const categories: Record<string, number> = {};
    filteredTickets.forEach(t => {
      const catName = (t.ticket_categories as any)?.name || "Outros";
      categories[catName] = (categories[catName] || 0) + 1;
    });
    
    return Object.entries(categories).map(([name, value]) => ({ name, value }));
  };

  const getEvaluationData = () => {
    const counts = [0, 0, 0, 0, 0];
    evaluations.forEach(e => {
      if (e.rating >= 1 && e.rating <= 5) counts[e.rating - 1]++;
    });
    
    return [
      { name: "Péssimo", value: counts[0], color: "#ef4444" },
      { name: "Ruim", value: counts[1], color: "#f97316" },
      { name: "Regular", value: counts[2], color: "#f59e0b" },
      { name: "Bom", value: counts[3], color: "#84cc16" },
      { name: "Ótimo", value: counts[4], color: "#10b981" },
    ];
  };

  const data = filteredTickets.length > 0 ? getWeeklyData() : [
    { name: "Seg", chamados: 0 },
    { name: "Ter", chamados: 0 },
    { name: "Qua", chamados: 0 },
    { name: "Qui", chamados: 0 },
    { name: "Sex", chamados: 0 },
    { name: "Sab", chamados: 0 },
    { name: "Dom", chamados: 0 },
  ];

  const pieData = filteredTickets.length > 0 ? getPieData() : [
    { name: "Sem Dados", value: 1 },
  ];

  const COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];
  const evaluationData = getEvaluationData();

  // Removed blocking loading state to allow layout/menu to show first
  // We'll use local loading states for data-heavy components


  return (
    <motion.div 
      variants={container}
      initial="hidden"
      animate="show"
      className="space-y-8 pb-10"
    >
      <SpamWarningModal />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-4xl font-extrabold tracking-tight facom-text-shimmer">Painel do Solicitante</h1>
          <p className="text-muted-foreground font-medium mt-1">Seja bem-vindo à sua central de chamados FACOM.</p>
        </div>
        <div className="flex items-center gap-4">
          <BrasiliaClock />
          <HelpTooltip elementKey="monitor-btn">
            <Button variant="outline" className="h-12 px-6 rounded-xl glass-card border-primary/20 hover:bg-primary/5" onClick={() => navigate("/chamados")}>
              Meus Atendimentos
            </Button>
          </HelpTooltip>
          <HelpTooltip elementKey="new-ticket-btn">
            <div className="relative group/ai">
              {/* Balão de fala da IA */}
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.9 }}
                animate={{ opacity: 0, y: 6, scale: 0.9 }}
                whileHover={{ opacity: 1, y: 0, scale: 1 }}
                className="pointer-events-none absolute -top-20 right-0 z-30 opacity-0 group-hover/ai:opacity-100 group-hover/ai:translate-y-0 translate-y-2 transition-all duration-300"
              >
                <div className="relative rounded-2xl border-2 border-primary/40 bg-background/95 backdrop-blur-md px-4 py-2 shadow-[0_10px_30px_rgba(59,130,246,0.35)] min-w-[220px]">
                  <p className="text-xs font-bold text-primary leading-tight">Olá! Sou a IA FACOM</p>
                  <p className="text-[11px] text-muted-foreground leading-snug">No que posso te ajudar?</p>
                  <span className="absolute -bottom-2 right-6 w-3 h-3 rotate-45 bg-background border-r-2 border-b-2 border-primary/40" />
                </div>
              </motion.div>
              <motion.div
                whileHover={{ rotate: [0, -6, 6, -6, 6, 0], transition: { duration: 0.6, repeat: Infinity } }}
                className="inline-block"
              >
                <Button id="new-ticket-btn" className="h-12 px-6 rounded-xl btn-3d-ai font-bold group relative overflow-hidden" onClick={() => navigate("/chamados/novo")}>
                  <div className="absolute inset-0 bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300" />
                  <JarvisIcon size={18} className="mr-2" />
                  <span className="relative z-10">NOVO CHAMADO</span>
                </Button>
              </motion.div>
            </div>
          </HelpTooltip>

          {/* Botão de Avaliação — só aparece quando há chamado fechado/resolvido sem avaliação. */}
          {pendingEvalTicketId && (
            <div className="relative flex items-center">
              <motion.div
                aria-hidden
                initial={{ x: 8, opacity: 0.6 }}
                animate={{ x: [8, -2, 8], opacity: [0.7, 1, 0.7] }}
                transition={{ duration: 1.1, repeat: Infinity }}
                className="absolute -right-12 top-1/2 -translate-y-1/2 pointer-events-none select-none flex items-center"
              >
                <span className="text-4xl font-black text-red-600 drop-shadow-[0_2px_6px_rgba(220,38,38,0.55)] leading-none">➡</span>
              </motion.div>
              <motion.div
                animate={{ scale: [1, 1.06, 1], boxShadow: [
                  "0 0 0 0 rgba(220,38,38,0.55)",
                  "0 0 0 12px rgba(220,38,38,0)",
                  "0 0 0 0 rgba(220,38,38,0)",
                ] }}
                transition={{ duration: 1.4, repeat: Infinity }}
                className="rounded-xl"
              >
                <Button
                  onClick={() => navigate(`/chamados/${pendingEvalTicketId}?avaliar=1`)}
                  className="h-12 px-6 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold uppercase tracking-wide shadow-lg"
                  title="Avalie o chamado anterior para liberar a abertura de novos chamados"
                >
                  <Star className="mr-2 h-5 w-5 fill-white" />
                  Avaliar Chamado
                </Button>
              </motion.div>
            </div>
          )}


        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <DashboardFilters value={period} onChange={setPeriod} />
        <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
          {filteredTickets.length} chamados no período
        </span>
      </div>

      <SLAIndicators tickets={filteredTickets} />

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { title: "Meus Chamados", val: stats.total, icon: Ticket, color: "text-primary", desc: "Total de solicitações", path: "/tickets" },
          { title: "Em Aberto", val: stats.open, icon: Clock, color: "text-facom-orange", desc: "Aguardando solução", path: "/tickets" },
          { title: "Resolvidos", val: stats.closed, icon: CheckCircle2, color: "text-green-500", desc: "Finalizados com sucesso", path: "/tickets" },
          { title: "SLA Crítico", val: stats.late, icon: AlertCircle, color: "text-destructive", desc: "Fora do prazo esperado", path: "/tickets" },
          { title: "Minhas Avaliações", val: stats.evaluations, icon: Star, color: "text-facom-yellow", desc: `Média: ${stats.averageRating}`, path: "/admin/evaluations" }
        ].map((s, i) => (
          <motion.div 
            key={i} 
            variants={item} 
            whileHover={{ scale: 1.05, rotateY: 10 }}
            whileTap={{ scale: 0.95 }}
            className="cursor-pointer"
            onClick={() => navigate(s.path.replace("/tickets", "/chamados"))}
          >
            <Card className="glass-card border-none shadow-[0_20px_50px_rgba(0,0,0,0.1)] hover:shadow-[0_20px_50px_rgba(232,93,58,0.2)] transition-all duration-500 relative overflow-hidden group">
              <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-[10px] font-bold uppercase tracking-wider opacity-60">{s.title}</CardTitle>
                <div className={`p-2 rounded-lg bg-background shadow-[inset_0_2px_4px_rgba(0,0,0,0.05)] ${s.color}`}>
                  <s.icon className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-black drop-shadow-sm">
                  {loading ? (
                    <div className="h-9 w-12 bg-primary/10 animate-pulse rounded-lg" />
                  ) : (
                    s.val
                  )}
                </div>
                <p className="text-[10px] font-bold mt-1 uppercase tracking-tighter opacity-50">{s.desc}</p>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-12">
        <motion.div 
          variants={item} 
          className="lg:col-span-8"
        >
          <Card 
            className={`glass-card border-none shadow-[0_30px_60px_rgba(0,0,0,0.12)] overflow-hidden h-full cursor-pointer transition-all duration-700 relative ${showFlash ? 'ring-2 ring-primary/40 shadow-[0_0_40px_rgba(59,130,246,0.4)]' : 'hover:shadow-[0_30px_60px_rgba(59,130,246,0.15)]'}`}
            onClick={() => navigate("/chamados")}
          >
            <CardHeader className="flex flex-row items-center justify-between relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full -mr-16 -mt-16 animate-pulse" />
              <div>
                <CardTitle className="text-lg font-bold flex items-center gap-2">
                  <Zap className="h-5 w-5 text-facom-yellow animate-bounce" />
                  Sua Atividade Semanal
                </CardTitle>
                <CardDescription>Fluxo de chamados abertos por você nos últimos 7 dias.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <div className="h-[300px] flex items-center justify-center">
                {chartsLoading ? (
                  <div className="flex flex-col items-center gap-2">
                    <RefreshCw className="h-8 w-8 animate-spin text-primary/30" />
                    <p className="text-[10px] font-bold uppercase tracking-widest opacity-30">Processando métricas...</p>
                  </div>
                ) : (
                  <motion.div
                    key={`chart-${data.length}-${data.map(d => d.chamados).join('-')}`}
                    initial={{ opacity: 0, scale: 0.92, y: 20 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                    className="h-full w-full relative group"
                    style={{ clipPath: 'inset(0 0 0 0)' }}
                  >
                    {/* Cortina de revelação que varre o gráfico da esquerda para a direita */}
                    <motion.div
                      initial={{ scaleX: 1 }}
                      animate={{ scaleX: 0 }}
                      transition={{ duration: 2.2, ease: [0.65, 0, 0.35, 1], delay: 0.1 }}
                      style={{ transformOrigin: 'right center' }}
                      className="absolute inset-0 z-30 pointer-events-none bg-gradient-to-r from-transparent via-primary/10 to-background"
                    />
                    {/* Linha vertical de scanner acompanhando a construção */}
                    <motion.div
                      initial={{ left: '0%', opacity: 0 }}
                      animate={{ left: '100%', opacity: [0, 1, 1, 0] }}
                      transition={{ duration: 2.4, ease: 'easeInOut', delay: 0.1 }}
                      className="absolute top-0 bottom-0 w-[3px] z-30 pointer-events-none bg-primary shadow-[0_0_30px_8px_rgba(59,130,246,0.8)]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-primary/5 to-transparent pointer-events-none z-0" />
                    
                    {/* Mirror/Reflection Effect Container */}
                    <div className="absolute bottom-[-150px] left-0 right-0 h-[300px] overflow-hidden opacity-20 pointer-events-none z-0 scale-y-[-1] blur-[3px]">
                       <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data} margin={{ top: 0, right: 30, left: 20, bottom: 0 }}>
                          <Area 
                            type="monotone" 
                            dataKey="chamados" 
                            stroke="var(--color-primary)" 
                            fill="var(--color-primary)" 
                            fillOpacity={0.3} 
                            strokeWidth={2}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>

                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart 
                        data={data} 
                        margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
                        className="relative z-10"
                      >
                        <defs>
                          <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="var(--color-primary)" stopOpacity={0.6} />
                            <stop offset="100%" stopColor="var(--color-primary)" stopOpacity={0} />
                          </linearGradient>
                          
                          {/* Realistic High Relief Filter (Alto Relevo) */}
                          <filter id="realistic-relief" x="-20%" y="-20%" width="140%" height="140%">
                            <feGaussianBlur in="SourceAlpha" stdDeviation="2" result="blur" />
                            <feOffset in="blur" dx="2" dy="2" result="offset" />
                            <feSpecularLighting in="blur" surfaceScale="5" specularConstant="0.8" specularExponent="20" lightingColor="#ffffff" result="specOut">
                              <fePointLight x="-5000" y="-10000" z="20000" />
                            </feSpecularLighting>
                            <feComposite in="specOut" in2="SourceAlpha" operator="in" result="specOut" />
                            <feComposite in="SourceGraphic" in2="specOut" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="litPaint" />
                            <feMerge>
                              <feMergeNode in="offset" />
                              <feMergeNode in="litPaint" />
                            </feMerge>
                          </filter>

                          {/* Neon Glow Filter with 3D depth */}
                          <filter id="neon-glow" x="-50%" y="-50%" width="200%" height="200%">
                            <feGaussianBlur stdDeviation="2" result="coloredBlur" />
                            <feGaussianBlur stdDeviation="6" result="coloredBlur2" />
                            <feOffset in="coloredBlur2" dx="2" dy="2" result="offsetBlur" />
                            <feMerge>
                              <feMergeNode in="offsetBlur" />
                              <feMergeNode in="coloredBlur" />
                              <feMergeNode in="SourceGraphic" />
                            </feMerge>
                          </filter>

                          <filter id="mirror-shadow" x="-20%" y="-20%" width="140%" height="140%">
                            <feDropShadow dx="0" dy="10" stdDeviation="15" floodOpacity="0.3" />
                          </filter>
                        </defs>
                        
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(0,0,0,0.05)" />
                        <XAxis 
                          dataKey="name" 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{fontSize: 12, fontWeight: 800, fill: 'var(--color-primary)'}} 
                        />
                        <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fontWeight: 800}} />
                        <Tooltip 
                          cursor={{stroke: 'var(--color-primary)', strokeWidth: 2, strokeDasharray: '5 5'}}
                          content={({ active, payload, label }) => {
                            if (!active || !payload?.length) return null;
                            return (
                              <motion.div
                                initial={{ opacity: 0, y: 10, scale: 0.85 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                transition={{ type: "spring", stiffness: 300, damping: 20 }}
                                className="rounded-2xl border-2 border-primary bg-background/95 backdrop-blur-md px-4 py-3 shadow-[0_25px_50px_-12px_rgba(59,130,246,0.5)]"
                                style={{ boxShadow: '0 0 20px rgba(59,130,246,0.6), 0 25px 50px -12px rgba(0,0,0,0.25)' }}
                              >
                                <p className="text-[10px] font-black uppercase tracking-widest text-primary">{label}</p>
                                <motion.p
                                  initial={{ scale: 0.5 }}
                                  animate={{ scale: 1 }}
                                  transition={{ delay: 0.05, type: "spring", stiffness: 400 }}
                                  className="text-2xl font-extrabold text-foreground"
                                >
                                  {payload[0].value}
                                  <span className="text-xs font-medium text-muted-foreground ml-1">chamados</span>
                                </motion.p>
                              </motion.div>
                            );
                          }}
                        />
                        
                        <Area 
                          type="monotone" 
                          dataKey="chamados" 
                          stroke="var(--color-primary)" 
                          fill="url(#areaGradient)" 
                          strokeWidth={12}
                          style={{ 
                            filter: 'url(#neon-glow) drop-shadow(0 0 12px rgba(59,130,246,0.9))',
                            strokeLinecap: 'round',
                            strokeLinejoin: 'round'
                          }}
                          animationBegin={400}
                          animationDuration={2200}
                          animationEasing="ease-out"
                          isAnimationActive={true}
                          dot={{ r: 8, fill: 'var(--color-primary)', strokeWidth: 4, stroke: '#fff', filter: 'url(#mirror-shadow)' }}
                          activeDot={{ r: 14, fill: 'var(--color-primary)', strokeWidth: 5, stroke: '#fff', style: { filter: 'drop-shadow(0 0 15px rgba(59,130,246,1))' } }}
                        />
                        {/* Camada adicional para efeito 3D Neon */}
                        <Area 
                          type="monotone" 
                          dataKey="chamados" 
                          stroke="rgba(255,255,255,0.4)" 
                          fill="none" 
                          strokeWidth={2}
                          style={{ filter: 'blur(1px)' }}
                          isAnimationActive={true}
                          animationDuration={2200}
                        />
                      </AreaChart>
                    </ResponsiveContainer>

                    {/* Flash neon — dispara a cada 41s (controlado por showFlash) */}
                    {showFlash && (
                      <>
                        {/* Flash sequencial 1: Varredura horizontal */}
                        <motion.div
                          className="absolute inset-0 pointer-events-none z-20 mix-blend-screen"
                          style={{
                            background: 'linear-gradient(90deg, transparent 0%, transparent 40%, rgba(125,211,252,0.9) 50%, rgba(255,255,255,1) 52%, rgba(125,211,252,0.9) 54%, transparent 65%, transparent 100%)',
                            backgroundSize: '200% 100%',
                          }}
                          initial={{ backgroundPosition: '200% 0%' }}
                          animate={{ backgroundPosition: '-100% 0%' }}
                          transition={{ duration: 2, ease: 'easeInOut' }}
                        />
                        {/* Flash sequencial 2: Pulso de borda */}
                        <motion.div
                          className="absolute inset-0 pointer-events-none z-30 rounded-xl border-4 border-primary/50 shadow-[inset_0_0_50px_rgba(59,130,246,0.5)]"
                          initial={{ opacity: 0, scale: 1.02 }}
                          animate={{ opacity: [0, 1, 0], scale: [1.02, 1, 1.02] }}
                          transition={{ duration: 1.5, delay: 1, repeat: 1 }}
                        />
                        {/* Flash sequencial 3: Brilho interno rápido */}
                        <motion.div
                          className="absolute inset-0 pointer-events-none z-20 mix-blend-screen opacity-70"
                          style={{
                            background: 'linear-gradient(90deg, transparent 0%, transparent 40%, rgba(59,130,246,0.8) 50%, transparent 60%, transparent 100%)',
                            backgroundSize: '200% 100%',
                          }}
                          initial={{ backgroundPosition: '-100% 0%' }}
                          animate={{ backgroundPosition: '200% 0%' }}
                          transition={{ duration: 2.5, ease: 'linear', delay: 0.5 }}
                        />
                      </>
                    )}

                    {/* 3D Relief Effect Ground Shadow */}
                    <div className="absolute -bottom-4 left-0 right-0 h-6 bg-primary/20 blur-2xl z-0 rounded-full mx-12 scale-x-110" />
                  </motion.div>
                )}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div 
          variants={item} 
          className="lg:col-span-4"
        >
          <Card 
            className="glass-card border-none shadow-[0_30px_60px_rgba(0,0,0,0.12)] h-full cursor-pointer hover:shadow-[0_30px_60px_rgba(232,93,58,0.15)] transition-all duration-500"
            onClick={() => navigate("/chamados")}
          >
            <CardHeader>
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-facom-yellow" />
                Suas Categorias
              </CardTitle>
              <CardDescription>Distribuição dos seus chamados.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="h-[250px] relative group">
                  {/* Mirrored Reflection for Pie */}
                  <div className="absolute bottom-[-100px] left-0 right-0 h-[200px] overflow-hidden opacity-10 pointer-events-none z-0 scale-y-[-1] blur-[5px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={pieData}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={80}
                          paddingAngle={5}
                          dataKey="value"
                          stroke="none"
                        >
                          {pieData.map((entry, index) => (
                            <Cell key={`cell-mirror-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart className="relative z-10">
                      <defs>
                        <filter id="pie-relief" x="-20%" y="-20%" width="140%" height="140%">
                          <feGaussianBlur in="SourceAlpha" stdDeviation="2" result="blur" />
                          <feSpecularLighting in="blur" surfaceScale="8" specularConstant="0.9" specularExponent="40" lightingColor="#ffffff" result="specOut">
                            <fePointLight x="-5000" y="-10000" z="20000" />
                          </feSpecularLighting>
                          <feComposite in="specOut" in2="SourceAlpha" operator="in" result="specOut" />
                          <feComposite in="SourceGraphic" in2="specOut" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="litPaint" />
                        </filter>
                      </defs>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={65}
                        outerRadius={95}
                        paddingAngle={10}
                        dataKey="value"
                        stroke="rgba(255,255,255,0.2)"
                        strokeWidth={2}
                        style={{ filter: 'url(#pie-relief)' }}
                        animationBegin={0}
                        animationDuration={1800}
                      >
                        {pieData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} className="hover:opacity-80 transition-all cursor-pointer" />
                        ))}
                      </Pie>
                      <Tooltip 
                        contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 30px rgba(0,0,0,0.1)', fontWeight: 'bold' }}
                      />
                    </PieChart>
                  </ResponsiveContainer>

                  {/* Flash Overlay for Pie */}
                  <motion.div 
                    className="absolute inset-0 pointer-events-none z-20 bg-gradient-to-r from-transparent via-white/40 to-transparent w-[200%] h-full"
                    initial={{ x: '-100%' }}
                    animate={showFlash ? { x: '100%' } : { x: '-100%' }}
                    transition={{ duration: 1.2, ease: "easeInOut", delay: 0.8 }}
                    style={{ skewX: -30 }}
                  />
                </div>
              <div className="mt-6 grid grid-cols-1 gap-2">
                {pieData.map((entry, index) => (
                  <div key={entry.name} className="flex items-center gap-3 bg-background/40 p-2 rounded-xl border border-border/20 shadow-sm">
                    <div className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                    <span className="text-[10px] font-bold opacity-70 truncate uppercase tracking-tighter">{entry.name}: {entry.value}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div 
          variants={item} 
          className="lg:col-span-12"
        >
          <Card 
            className="glass-card border-none shadow-[0_30px_60px_rgba(0,0,0,0.12)] cursor-pointer hover:shadow-[0_30px_60px_rgba(16,185,129,0.15)] transition-all duration-500"
            onClick={() => navigate("/admin/evaluations")}
          >
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-xl font-black uppercase tracking-tighter flex items-center gap-2">
                  <Star className="h-6 w-6 text-facom-yellow" fill="currentColor" />
                  Suas Avaliações
                </CardTitle>
                <CardDescription>Satisfação com seus atendimentos finalizados.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <div className="h-[300px] relative group">
                <div className="absolute inset-0 bg-gradient-to-t from-primary/5 to-transparent pointer-events-none" />
                
                {/* Mirrored Reflection for Evaluations */}
                <div className="absolute bottom-[-150px] left-0 right-0 h-[300px] overflow-hidden opacity-10 pointer-events-none z-0 scale-y-[-1] blur-[4px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={evaluationData}>
                      <Bar dataKey="value" radius={[0, 0, 10, 10]} barSize={60}>
                        {evaluationData.map((entry, index) => (
                          <Cell key={`cell-mirror-${index}`} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={evaluationData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }} className="relative z-10">
                    <defs>
                      <filter id="eval-relief" x="-20%" y="-20%" width="140%" height="140%">
                        <feGaussianBlur in="SourceAlpha" stdDeviation="3" result="blur" />
                        <feOffset in="blur" dx="3" dy="3" result="offset" />
                        <feSpecularLighting in="blur" surfaceScale="10" specularConstant="0.75" specularExponent="35" lightingColor="#ffffff" result="specOut">
                          <fePointLight x="-5000" y="-10000" z="20000" />
                        </feSpecularLighting>
                        <feComposite in="specOut" in2="SourceAlpha" operator="in" result="specOut" />
                        <feComposite in="SourceGraphic" in2="specOut" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="litPaint" />
                      </filter>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(0,0,0,0.05)" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 12, fontWeight: 700}} />
                    <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fontWeight: 700}} />
                    <Tooltip 
                      cursor={{fill: 'rgba(0,0,0,0.02)'}}
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 30px rgba(0,0,0,0.1)', fontWeight: 'bold' }}
                    />
                    <Bar 
                      dataKey="value" 
                      radius={[12, 12, 4, 4]} 
                      barSize={60}
                      style={{ filter: 'url(#eval-relief)' }}
                      animationDuration={1500}
                    >
                      {evaluationData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} className="hover:brightness-110 transition-all" />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>

                {/* Flash Overlay for Evaluations */}
                <motion.div 
                  className="absolute inset-0 pointer-events-none z-20 bg-gradient-to-r from-transparent via-white/50 to-transparent w-[200%] h-full"
                  initial={{ x: '-100%' }}
                  animate={showFlash ? { x: '100%' } : { x: '-100%' }}
                  transition={{ duration: 1.2, ease: "easeInOut", delay: 1.6 }}
                  style={{ skewX: -30 }}
                />
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      <motion.div variants={item}>
        <Card className="glass-card border-none shadow-2xl overflow-hidden">
          <CardHeader className="bg-primary/5">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-xl font-bold flex items-center gap-2">
                   <Sparkles className="h-5 w-5 text-facom-yellow" />
                   Timeline de Ocorrências
                </CardTitle>
                <CardDescription>Seus chamados mais recentes.</CardDescription>
              </div>
              <Button variant="ghost" size="sm" className="rounded-xl font-bold hover:bg-primary/10" onClick={() => navigate("/chamados")}>
                VER TODOS
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            {recentTickets.length > 0 ? (
              <div className="space-y-4">
                {recentTickets.map((ticket) => (
                  <div 
                    key={ticket.id} 
                    className="flex items-center justify-between p-4 rounded-2xl bg-background/40 border border-border/10 hover:border-primary/20 hover:bg-primary/5 transition-all cursor-pointer group"
                    onClick={() => navigate(`/chamados/${ticket.id}`)}
                  >
                    <div className="flex items-center gap-4">
                      <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-bold">
                        #{ticket.ticket_number}
                      </div>
                      <div>
                        <p className="font-bold text-sm group-hover:text-primary transition-colors">{ticket.title}</p>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-widest">
                          {ticket.ticket_categories?.name || "Sem Categoria"} • {format(new Date(ticket.created_at), "dd 'de' MMMM", { locale: ptBR })}
                        </p>
                      </div>
                    </div>
                    <Badge variant="outline" className="rounded-lg uppercase text-[10px] font-black px-3 py-1 bg-background">
                      {ticket.status}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-10 opacity-50">
                <Ticket className="h-12 w-12 mx-auto mb-4" />
                <p className="font-bold">Nenhum chamado recente encontrado.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>

      <DashboardAuditLog />
    </motion.div>
  );
}
