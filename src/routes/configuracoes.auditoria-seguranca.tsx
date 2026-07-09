import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ShieldAlert, Loader2, RefreshCw, CalendarClock, ClipboardList, Activity, FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { toast } from "sonner";

type Priority = "P0" | "P1" | "P2" | "P3";
type Status =
  | "open"
  | "in_progress"
  | "fixed"
  | "validated"
  | "accepted"
  | "not_applicable"
  | "pending_external";

interface Finding {
  id: string;
  finding_code: string;
  title: string;
  priority: Priority;
  category: string;
  status: Status;
  recommendation: string | null;
  evidence: string | null;
  due_date: string | null;
  updated_at: string;
}

interface Run {
  id: string;
  started_at: string;
  finished_at: string | null;
  status: string;
  summary: string | null;
  total_findings: number;
  p0_count: number;
  p1_count: number;
  p2_count: number;
  p3_count: number;
  mode: string;
}

interface Schedule {
  id: string;
  name: string;
  frequency: string;
  day_rule: string;
  time_of_day: string;
  timezone: string;
  active: boolean;
  require_admin_approval: boolean;
  notify_admins: boolean;
}

interface RemediationLog {
  id: string;
  finding_id: string;
  action: string;
  old_status: string | null;
  new_status: string | null;
  notes: string | null;
  executed_at: string;
}

const PRIORITY_COLORS: Record<Priority, string> = {
  P0: "bg-red-500/15 text-red-600 border-red-500/30",
  P1: "bg-orange-500/15 text-orange-600 border-orange-500/30",
  P2: "bg-yellow-500/15 text-yellow-700 border-yellow-500/30",
  P3: "bg-blue-500/15 text-blue-600 border-blue-500/30",
};

const STATUS_LABEL: Record<Status, string> = {
  open: "Aberto",
  in_progress: "Em correção",
  fixed: "Corrigido",
  validated: "Validado",
  accepted: "Aceito como risco",
  not_applicable: "Não aplicável",
  pending_external: "Pendente (externo)",
};

const STATUS_ORDER: Status[] = [
  "open",
  "in_progress",
  "fixed",
  "validated",
  "pending_external",
  "accepted",
  "not_applicable",
];

export default function AuditoriaSegurancaPage() {
  const { user, role, loading: userLoading } = useCurrentUser();
  const isAdmin = role === "administrador";

  const [findings, setFindings] = useState<Finding[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [logs, setLogs] = useState<RemediationLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    const [f, r, s, l] = await Promise.all([
      supabase.from("security_audit_findings" as any).select("*").order("priority").order("finding_code"),
      supabase.from("security_audit_runs" as any).select("*").order("started_at", { ascending: false }),
      supabase.from("security_audit_schedules" as any).select("*").order("created_at"),
      supabase.from("security_audit_remediation_logs" as any).select("*").order("executed_at", { ascending: false }).limit(100),
    ]);
    if (f.data) setFindings(f.data as any);
    if (r.data) setRuns(r.data as any);
    if (s.data) setSchedules(s.data as any);
    if (l.data) setLogs(l.data as any);
    setLoading(false);
  };

  useEffect(() => {
    if (isAdmin) loadAll();
  }, [isAdmin]);

  const stats = useMemo(() => {
    const total = findings.length;
    const byStatus: Record<Status, number> = {
      open: 0, in_progress: 0, fixed: 0, validated: 0,
      accepted: 0, not_applicable: 0, pending_external: 0,
    };
    const byPriority: Record<Priority, number> = { P0: 0, P1: 0, P2: 0, P3: 0 };
    findings.forEach((f) => {
      byStatus[f.status]++;
      byPriority[f.priority]++;
    });
    const remediated = byStatus.fixed + byStatus.validated;
    const pct = total === 0 ? 0 : Math.round((remediated / total) * 100);
    return { total, byStatus, byPriority, remediated, pct };
  }, [findings]);

  const updateStatus = async (finding: Finding, newStatus: Status) => {
    if (finding.status === newStatus) return;
    setUpdatingId(finding.id);
    const { error } = await supabase
      .from("security_audit_findings" as any)
      .update({ status: newStatus })
      .eq("id", finding.id);
    if (error) {
      toast.error("Falha ao atualizar status");
      setUpdatingId(null);
      return;
    }
    await supabase.from("security_audit_remediation_logs" as any).insert({
      finding_id: finding.id,
      action: "status_change",
      old_status: finding.status,
      new_status: newStatus,
      executed_by: user?.id,
      notes: `Alterado via painel de Auditoria de Segurança`,
    });
    toast.success("Status atualizado");
    setUpdatingId(null);
    loadAll();
  };

  if (userLoading) {
    return (
      <div className="flex items-center justify-center p-12">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="p-8">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5" /> Acesso restrito
            </CardTitle>
            <CardDescription>
              Esta área é exclusiva para administradores do sistema.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
            <ShieldAlert className="h-7 w-7 text-primary" />
            Auditoria de Segurança
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Painel de governança de segurança do sistema. Modo leitura por padrão — correções exigem aprovação de administrador.
          </p>
        </div>
        <Button variant="outline" onClick={loadAll} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} /> Atualizar
        </Button>
      </div>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="overview"><Activity className="h-4 w-4 mr-1" /> Visão geral</TabsTrigger>
          <TabsTrigger value="findings"><ClipboardList className="h-4 w-4 mr-1" /> Achados</TabsTrigger>
          <TabsTrigger value="plan"><FileText className="h-4 w-4 mr-1" /> Plano de ação</TabsTrigger>
          <TabsTrigger value="schedule"><CalendarClock className="h-4 w-4 mr-1" /> Agenda</TabsTrigger>
          <TabsTrigger value="logs">Logs</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard label="Total de achados" value={stats.total} />
            <StatCard label="Corrigidos / Validados" value={stats.remediated} sub={`${stats.pct}%`} />
            <StatCard label="P0 pendentes" value={stats.byPriority.P0} tone="danger" />
            <StatCard label="P1 abertos" value={stats.byPriority.P1} tone="warning" />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Distribuição por status</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {STATUS_ORDER.map((s) => (
                <div key={s} className="rounded-lg border p-3">
                  <div className="text-xs text-muted-foreground">{STATUS_LABEL[s]}</div>
                  <div className="text-2xl font-semibold">{stats.byStatus[s]}</div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Última execução</CardTitle>
            </CardHeader>
            <CardContent>
              {runs[0] ? (
                <div className="space-y-1 text-sm">
                  <div><strong>Iniciada:</strong> {new Date(runs[0].started_at).toLocaleString("pt-BR")}</div>
                  <div><strong>Status:</strong> {runs[0].status}</div>
                  <div><strong>Modo:</strong> {runs[0].mode}</div>
                  <div><strong>Resumo:</strong> {runs[0].summary}</div>
                  <div className="flex gap-2 mt-2">
                    <Badge className={PRIORITY_COLORS.P0}>P0: {runs[0].p0_count}</Badge>
                    <Badge className={PRIORITY_COLORS.P1}>P1: {runs[0].p1_count}</Badge>
                    <Badge className={PRIORITY_COLORS.P2}>P2: {runs[0].p2_count}</Badge>
                    <Badge className={PRIORITY_COLORS.P3}>P3: {runs[0].p3_count}</Badge>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Nenhuma execução registrada.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="findings">
          <Card>
            <CardHeader>
              <CardTitle>Achados ({findings.length})</CardTitle>
              <CardDescription>
                Atualize o status conforme cada correção avança. Cada alteração fica registrada em Logs.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Código</TableHead>
                    <TableHead>Prioridade</TableHead>
                    <TableHead>Título</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {findings.map((f) => (
                    <TableRow key={f.id}>
                      <TableCell className="font-mono text-xs">{f.finding_code}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={PRIORITY_COLORS[f.priority]}>{f.priority}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{f.title}</div>
                        {f.recommendation && (
                          <div className="text-xs text-muted-foreground mt-1">{f.recommendation}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">{f.category}</TableCell>
                      <TableCell>
                        <Select
                          value={f.status}
                          onValueChange={(v) => updateStatus(f, v as Status)}
                          disabled={updatingId === f.id}
                        >
                          <SelectTrigger className="w-[180px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {STATUS_ORDER.map((s) => (
                              <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="plan">
          <Card>
            <CardHeader>
              <CardTitle>Plano de ação por prioridade</CardTitle>
              <CardDescription>Ordem recomendada de correção.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {(["P0","P1","P2","P3"] as Priority[]).map((p) => {
                const items = findings.filter((f) => f.priority === p);
                if (items.length === 0) return null;
                return (
                  <div key={p}>
                    <div className="flex items-center gap-2 mb-2">
                      <Badge className={PRIORITY_COLORS[p]}>{p}</Badge>
                      <span className="text-sm text-muted-foreground">{items.length} item(ns)</span>
                    </div>
                    <ul className="space-y-2 pl-4">
                      {items.map((f) => (
                        <li key={f.id} className="text-sm">
                          <span className="font-mono text-xs mr-2">{f.finding_code}</span>
                          <span className="font-medium">{f.title}</span>
                          <span className="ml-2 text-xs text-muted-foreground">— {STATUS_LABEL[f.status]}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="schedule">
          <Card>
            <CardHeader>
              <CardTitle>Agendas de auditoria</CardTitle>
              <CardDescription>
                A auditoria mensal roda em modo leitura. Correções automáticas exigem aprovação explícita.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {schedules.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma agenda configurada.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nome</TableHead>
                      <TableHead>Frequência</TableHead>
                      <TableHead>Dia</TableHead>
                      <TableHead>Horário</TableHead>
                      <TableHead>Ativa</TableHead>
                      <TableHead>Aprovação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {schedules.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="font-medium">{s.name}</TableCell>
                        <TableCell>{s.frequency}</TableCell>
                        <TableCell>{s.day_rule}</TableCell>
                        <TableCell>{s.time_of_day} ({s.timezone})</TableCell>
                        <TableCell>{s.active ? "Sim" : "Não"}</TableCell>
                        <TableCell>{s.require_admin_approval ? "Obrigatória" : "Automática"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="logs">
          <Card>
            <CardHeader>
              <CardTitle>Logs de remediação</CardTitle>
              <CardDescription>Últimas 100 ações registradas.</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {logs.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sem registros ainda.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Data</TableHead>
                      <TableHead>Ação</TableHead>
                      <TableHead>Status anterior</TableHead>
                      <TableHead>Novo status</TableHead>
                      <TableHead>Notas</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logs.map((l) => (
                      <TableRow key={l.id}>
                        <TableCell className="text-xs">{new Date(l.executed_at).toLocaleString("pt-BR")}</TableCell>
                        <TableCell>{l.action}</TableCell>
                        <TableCell className="text-xs">{l.old_status ? STATUS_LABEL[l.old_status as Status] : "—"}</TableCell>
                        <TableCell className="text-xs">{l.new_status ? STATUS_LABEL[l.new_status as Status] : "—"}</TableCell>
                        <TableCell className="text-xs">{l.notes}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function StatCard({
  label, value, sub, tone,
}: { label: string; value: number; sub?: string; tone?: "danger" | "warning" }) {
  const toneCls =
    tone === "danger" ? "text-red-600" :
    tone === "warning" ? "text-orange-600" : "";
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className={`text-3xl font-bold ${toneCls}`}>{value}</div>
        {sub && <div className="text-xs text-muted-foreground mt-1">{sub}</div>}
      </CardContent>
    </Card>
  );
}
