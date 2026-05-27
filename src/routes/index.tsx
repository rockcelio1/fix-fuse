import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { HelpTooltip } from "@/components/HelpTooltip";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  Ticket, 
  Clock, 
  CheckCircle2, 
  AlertCircle,
  TrendingUp,
  Users,
  Building2,
  Plus,
  ArrowRight,
  Sparkles,
  Zap,
  Bot,
  Star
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
import facomLogo from "@/assets/facom-logo.png";

export const Route = createFileRoute("/")({
  component: DashboardComponent,
});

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

function DashboardComponent() {
  const navigate = useNavigate();
  const { user, role } = useCurrentUser();
  const [recentTickets, setRecentTickets] = useState<any[]>([]);
  const [allTickets, setAllTickets] = useState<any[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    open: 0,
    closed: 0,
    late: 0,
    evaluations: 0,
    averageRating: 0
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      if (!user) return;
      
      try {
        setLoading(true);
        const isRequester = role === 'solicitante';
        
        let ticketsQuery = supabase
          .from("tickets")
          .select("status, created_at, title, ticket_number, id, user_id, ticket_categories(name)");
          
        let evaluationsQuery = supabase
          .from("ticket_evaluations")
          .select("rating, user_id");

        // Filter for "solicitante" as requested
        if (isRequester) {
          ticketsQuery = ticketsQuery.eq("user_id", user.id);
          evaluationsQuery = evaluationsQuery.eq("user_id", user.id);
        }

        const [{ data: tickets, error: ticketsError }, { data: evaluations, error: evalError }] = await Promise.all([
          ticketsQuery,
          evaluationsQuery
        ]);
        
        if (ticketsError) {
          console.error("Error fetching tickets:", ticketsError);
        } else if (tickets) {
          const total = tickets.length;
          const open = tickets.filter(t => !["resolvido", "fechado", "cancelado"].includes(t.status)).length;
          const closed = tickets.filter(t => ["fechado", "resolvido"].includes(t.status)).length;
          const late = 0; 
          
          let avgRating = 0;
          if (evaluations && evaluations.length > 0) {
            avgRating = evaluations.reduce((acc, curr) => acc + curr.rating, 0) / evaluations.length;
          }

          setStats({ 
            total, 
            open, 
            closed, 
            late, 
            evaluations: evaluations?.length || 0,
            averageRating: Number(avgRating.toFixed(1))
          });
          setAllTickets(tickets);
          setRecentTickets(tickets.slice(0, 5));
        }
      } catch (err) {
        console.error("Catch error in dashboard:", err);
      } finally {
        setLoading(false);
      }
    }
    
    if (user) {
      fetchData();
    }
  }, [user, role]);

  // Gerar dados reais para os gráficos baseados nos chamados do usuário
  const getWeeklyData = () => {
    const days = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sab"];
    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      return { 
        name: days[d.getDay()], 
        chamados: recentTickets.filter(t => {
          const ticketDate = new Date(t.created_at);
          return ticketDate.getDate() === d.getDate() && ticketDate.getMonth() === d.getMonth();
        }).length 
      };
    });
    return last7Days;
  };

  const getPieData = () => {
    const categories: Record<string, number> = {};
    recentTickets.forEach(t => {
      const catName = t.ticket_categories?.name || "Outros";
      categories[catName] = (categories[catName] || 0) + 1;
    });
    
    return Object.entries(categories).map(([name, value]) => ({ name, value }));
  };

  const data = recentTickets.length > 0 ? getWeeklyData() : [
    { name: "Seg", chamados: 0 },
    { name: "Ter", chamados: 0 },
    { name: "Qua", chamados: 0 },
    { name: "Qui", chamados: 0 },
    { name: "Sex", chamados: 0 },
    { name: "Sab", chamados: 0 },
    { name: "Dom", chamados: 0 },
  ];

  const pieData = recentTickets.length > 0 ? getPieData() : [
    { name: "Sem Dados", value: 1 },
  ];

  const COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];
  
  const evaluationData = [
    { name: "Péssimo", value: 5, color: "#ef4444" },
    { name: "Ruim", value: 10, color: "#f97316" },
    { name: "Regular", value: 20, color: "#f59e0b" },
    { name: "Bom", value: 45, color: "#84cc16" },
    { name: "Ótimo", value: 80, color: "#10b981" },
  ];

  if (loading) return (
    <div className="flex h-[60vh] w-full items-center justify-center">
       <div className="flex flex-col items-center gap-4">
          <motion.img 
            src={facomLogo} 
            alt="FACOM" 
            initial={{ rotate: 0 }}
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 8, ease: "linear" }}
            className="h-32 w-32 drop-shadow-[0_0_25px_rgba(232,93,58,0.4)]" 
          />
          <p className="text-sm font-bold uppercase tracking-widest facom-text-shimmer">Carregando Dados...</p>
       </div>
    </div>
  );

  return (
    <motion.div 
      variants={container}
      initial="hidden"
      animate="show"
      className="space-y-8 pb-10"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-4xl font-extrabold tracking-tight facom-text-shimmer">Dashboard Operacional</h1>
          <p className="text-muted-foreground font-medium mt-1">Bem-vindo à Central de Inteligência FACOM.</p>
        </div>
        <div className="flex items-center gap-4">
          <HelpTooltip elementKey="monitor-btn">
            <Button variant="outline" className="h-12 px-6 rounded-xl glass-card border-primary/20 hover:bg-primary/5" onClick={() => navigate({ to: "/tickets" })}>
              Monitorar Atendimentos
            </Button>
          </HelpTooltip>
          <HelpTooltip elementKey="new-ticket-btn">
            <Button id="new-ticket-btn" className="h-12 px-6 rounded-xl btn-3d-ai font-bold" onClick={() => navigate({ to: "/tickets/new" })}>
              <Plus className="mr-2 h-5 w-5" /> NOVO CHAMADO
            </Button>
          </HelpTooltip>
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { title: "Total de Chamados", val: stats.total, icon: Ticket, color: "text-primary", desc: "Volume total histórico", path: "/tickets" },
          { title: "Fila de Espera", val: stats.open, icon: Clock, color: "text-facom-orange", desc: "Aguardando atendimento", path: "/tickets" },
          { title: "Resolvidos (Mês)", val: stats.closed, icon: CheckCircle2, color: "text-green-500", desc: "Chamados finalizados", path: "/tickets" },
          { title: "Críticos / SLA", val: stats.late, icon: AlertCircle, color: "text-destructive", desc: "Prioridade crítica", path: "/tickets" },
          { title: "Avaliações Chamados", val: stats.evaluations, icon: Star, color: "text-facom-yellow", desc: `Média: ${stats.averageRating}`, path: "/admin/evaluations" }
        ].map((s, i) => (
          <motion.div 
            key={i} 
            variants={item} 
            whileHover={{ scale: 1.05, rotateY: 10 }}
            whileTap={{ scale: 0.95 }}
            className="cursor-pointer"
            onClick={() => navigate({ to: s.path as any })}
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
                <div className="text-3xl font-black drop-shadow-sm">{s.val}</div>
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
          whileHover={{ translateZ: 20 }}
          style={{ transformStyle: 'preserve-3d' }}
        >
          <Card 
            className="glass-card border-none shadow-[0_30px_60px_rgba(0,0,0,0.12)] overflow-hidden h-full cursor-pointer hover:shadow-[0_30px_60px_rgba(59,130,246,0.15)] transition-all duration-500"
            onClick={() => navigate({ to: "/tickets" })}
          >
            <CardHeader className="flex flex-row items-center justify-between relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full -mr-16 -mt-16 animate-pulse" />
              <div>
                <CardTitle className="text-lg font-bold flex items-center gap-2">
                  <Zap className="h-5 w-5 text-facom-yellow animate-bounce" />
                  Fluxo de Demandas
                </CardTitle>
                <CardDescription>Análise semanal de incidentes com flash intermitente.</CardDescription>
              </div>
              <div className="flex gap-2">
                <div className="h-2 w-2 rounded-full bg-blue-500 animate-ping" />
                <div className="h-2 w-2 rounded-full bg-blue-500" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="h-[300px] chart-3d-container">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data}>
                    <defs>
                      <linearGradient id="colorChamados" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0}/>
                      </linearGradient>
                      <filter id="shadow" height="200%">
                        <feGaussianBlur in="SourceAlpha" stdDeviation="3" />
                        <feOffset dx="2" dy="4" result="offsetblur" />
                        <feComponentTransfer>
                          <feFuncA type="linear" slope="0.5" />
                        </feComponentTransfer>
                        <feMerge>
                          <feMergeNode />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(0,0,0,0.05)" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 12, fontWeight: 600}} />
                    <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fontWeight: 600}} />
                    <Tooltip 
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)', background: 'rgba(255,255,255,0.9)' }}
                    />
                    <Area 
                      type="monotone" 
                      dataKey="chamados" 
                      stroke="var(--color-primary)" 
                      strokeWidth={4} 
                      fillOpacity={1} 
                      fill="url(#colorChamados)" 
                      filter="url(#shadow)"
                      className="animate-chart-flash"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div 
          variants={item} 
          className="lg:col-span-4"
          whileHover={{ translateZ: 20 }}
          style={{ transformStyle: 'preserve-3d' }}
        >
          <Card 
            className="glass-card border-none shadow-[0_30px_60px_rgba(0,0,0,0.12)] h-full cursor-pointer hover:shadow-[0_30px_60px_rgba(232,93,58,0.15)] transition-all duration-500"
            onClick={() => navigate({ to: "/tickets" })}
          >
            <CardHeader>
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-facom-yellow" />
                Categorias em Foco
              </CardTitle>
              <CardDescription>Distribuição com efeito flash.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[250px] relative chart-3d-container">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={90}
                      paddingAngle={8}
                      dataKey="value"
                      stroke="none"
                      className="animate-chart-flash"
                    >
                      {pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} filter="url(#shadow)" />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                   <div className="text-center">
                     <p className="text-2xl font-black">100%</p>
                     <p className="text-[8px] uppercase font-bold opacity-50">Distribuição</p>
                   </div>
                </div>
              </div>
              <div className="mt-6 grid grid-cols-2 gap-4">
                {pieData.map((entry, index) => (
                  <div key={entry.name} className="flex items-center gap-3 bg-background/40 p-2 rounded-xl border border-border/20 shadow-sm">
                    <div className="h-3 w-3 rounded-full shrink-0 shadow-[0_2px_4px_rgba(0,0,0,0.2)]" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                    <span className="text-[10px] font-bold opacity-70 truncate uppercase tracking-tighter">{entry.name}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div 
          variants={item} 
          className="lg:col-span-12"
          whileHover={{ scale: 1.01 }}
        >
          <Card 
            className="glass-card border-none shadow-[0_30px_60px_rgba(0,0,0,0.12)] cursor-pointer hover:shadow-[0_30px_60px_rgba(16,185,129,0.15)] transition-all duration-500"
            onClick={() => navigate({ to: "/admin/evaluations" })}
          >
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-xl font-black uppercase tracking-tighter flex items-center gap-2">
                  <Star className="h-6 w-6 text-facom-yellow animate-star-flash" fill="currentColor" />
                  Avaliação de Chamados
                </CardTitle>
                <CardDescription>Satisfação dos usuários com gráficos 3D e cores das estrelas.</CardDescription>
              </div>
              <Badge variant="outline" className="border-green-500/20 text-green-500 bg-green-500/5">Tempo Real</Badge>
            </CardHeader>
            <CardContent>
              <div className="h-[300px] chart-3d-container">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={evaluationData}>
                    <defs>
                      <filter id="barShadow">
                        <feDropShadow dx="2" dy="4" stdDeviation="3" floodOpacity="0.3" />
                      </filter>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(0,0,0,0.05)" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 12, fontWeight: 700}} />
                    <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fontWeight: 700}} />
                    <Tooltip 
                      cursor={{fill: 'rgba(0,0,0,0.02)'}}
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)' }}
                    />
                    <Bar 
                      dataKey="value" 
                      radius={[10, 10, 0, 0]} 
                      barSize={60}
                      animationBegin={200}
                      animationDuration={1500}
                    >
                      {evaluationData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} filter="url(#barShadow)" />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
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
                <CardDescription>Fluxo de trabalho em tempo real.</CardDescription>
              </div>
              <Button variant="ghost" size="sm" className="rounded-xl font-bold hover:bg-primary/10" onClick={() => navigate({ to: "/tickets" })}>
                EXPLORAR TUDO <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {recentTickets.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground italic flex flex-col items-center gap-3">
                <div className="p-4 bg-muted/50 rounded-full">
                  <Ticket className="h-10 w-10 opacity-20" />
                </div>
                Nenhum chamado registrado para este período.
              </div>
            ) : (
              <div className="divide-y divide-border/20">
                {recentTickets.map((ticket) => (
                  <div 
                    key={ticket.id} 
                    className="flex items-center justify-between p-6 hover:bg-primary/[0.02] transition-colors cursor-pointer group" 
                    onClick={() => navigate({ to: "/tickets/$ticketId", params: { ticketId: ticket.id } })}
                  >
                    <div className="flex items-center gap-6">
                      <div className="bg-primary/10 p-4 rounded-2xl text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-all duration-300 shadow-sm">
                        <Ticket className="h-6 w-6" />
                      </div>
                      <div>
                        <p className="text-base font-bold leading-tight group-hover:text-primary transition-colors">{ticket.title}</p>
                        <div className="flex items-center gap-3 mt-1.5">
                          <Badge variant="secondary" className="text-[9px] uppercase font-black tracking-widest bg-muted/80">{ticket.ticket_number}</Badge>
                          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-tighter">
                            {format(new Date(ticket.created_at), "dd MMM yyyy", { locale: ptBR })}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <Badge className={`
                        px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest
                        ${ticket.status === 'novo' ? 'bg-blue-500/10 text-blue-500 border-blue-500/20' : 
                          ticket.status === 'em_atendimento' ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' :
                          'bg-green-500/10 text-green-500 border-green-500/20'}
                      `}>
                        {ticket.status.replace("_", " ")}
                      </Badge>
                      <div className="h-10 w-10 flex items-center justify-center rounded-full opacity-0 group-hover:opacity-100 transition-opacity bg-primary/10">
                        <ArrowRight className="h-4 w-4 text-primary" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  );
}