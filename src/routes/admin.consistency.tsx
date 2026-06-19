import { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { ProfileAuditPanel } from "@/components/admin/ProfileAuditPanel";

export default function ConsistencyPage() {
  const { user, role, loading: userLoading } = useCurrentUser();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const tab = searchParams.get("tab") ?? "overview";
  const setTab = (next: string) => {
    const params = new URLSearchParams(searchParams);
    params.set("tab", next);
    setSearchParams(params, { replace: true });
  };
  const blockedLoggedRef = useRef(false);

  const fetchStats = async () => {
    setLoading(true);
    try {
      const { data: tickets } = await supabase.from('tickets').select('id, ticket_number');
      const { data: history } = await supabase.from('ticket_history').select('ticket_id');
      const { data: notifications } = await supabase.from('notifications').select('event_key');

      const ticketsWithoutHistory = tickets?.filter(t => !history?.some(h => h.ticket_id === t.id)) || [];
      const notificationsWithoutKey = notifications?.filter(n => !n.event_key) || [];

      setStats({
        totalTickets: tickets?.length || 0,
        ticketsWithoutHistory: ticketsWithoutHistory.length,
        notificationsWithoutKey: notificationsWithoutKey.length,
      });
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  if (userLoading) {
    return (
      <div className="p-8 text-center text-muted-foreground" role="status" aria-live="polite">
        <RefreshCw className="mx-auto mb-2 h-5 w-5 animate-spin" />
        Carregando permissões...
      </div>
    );
  }

  if (role !== 'administrador') {
    if (!blockedLoggedRef.current) {
      blockedLoggedRef.current = true;
      (supabase as any)
        .from("system_audit_logs")
        .insert({
          action: "consistency_access_denied",
          entity_type: "route",
          entity_id: "/admin/consistency",
          user_id: user?.id ?? null,
          details: { role, path: "/admin/consistency", user_agent: navigator.userAgent },
        })
        .then(({ error }: any) => {
          if (error) console.warn("audit log failed", error);
        });
    }
    return <div className="p-8 text-center">Acesso negado.</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold tracking-tight">Saúde do Sistema</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => navigate("/admin/audit")}>
            <ShieldAlert className="mr-2 h-4 w-4" />
            Auditoria Avançada
          </Button>
          <Button onClick={fetchStats} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Atualizar Diagnóstico
          </Button>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Chamados Totais</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.totalTickets || 0}</div>
          </CardContent>
        </Card>
        <Card className={stats?.ticketsWithoutHistory > 0 ? "border-red-500 bg-red-50" : ""}>
          <CardHeader>
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-500" />
              Sem Histórico
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.ticketsWithoutHistory || 0}</div>
          </CardContent>
        </Card>
        <Card className={stats?.notificationsWithoutKey > 0 ? "border-amber-500 bg-amber-50" : ""}>
          <CardHeader>
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Notificações sem Chave
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.notificationsWithoutKey || 0}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6">
        <ProfileAuditPanel />

        <Card>
          <CardHeader>
            <CardTitle>Auditoria de Dados</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              A auditoria verifica inconsistências entre chamados, históricos e notificações.
            </p>
            <Button variant="outline" className="w-full" onClick={() => toast.info("Auditoria detalhada em desenvolvimento")}>
              Executar Auditoria Completa
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
