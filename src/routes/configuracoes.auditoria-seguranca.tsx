import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  ShieldAlert, Loader2, RefreshCw, CalendarClock, ClipboardList,
  Activity, FileText, Download, Wrench, Filter, X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { toast } from "sonner";
import { LgpdSubnav } from "@/components/admin/LgpdSubnav";

type Priority = "P0" | "P1" | "P2" | "P3";
type Status =
  | "open" | "in_progress" | "fixed" | "validated"
  | "accepted" | "not_applicable" | "pending_external";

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
  id: string; started_at: string; finished_at: string | null;
  status: string; summary: string | null; total_findings: number;
  p0_count: number; p1_count: number; p2_count: number; p3_count: number; mode: string;
}
interface Schedule {
  id: string; name: string; frequency: string; day_rule: string;
  time_of_day: string; timezone: string; active: boolean;
  require_admin_approval: boolean; notify_admins: boolean;
}
interface RemediationLog {
  id: string; finding_id: string; action: string;
  old_status: string | null; new_status: string | null;
  notes: string | null; executed_at: string;
}

const PRIORITY_COLORS: Record<Priority, string> = {
  P0: "bg-red-500/15 text-red-600 border-red-500/30",
  P1: "bg-orange-500/15 text-orange-600 border-orange-500/30",
  P2: "bg-yellow-500/15 text-yellow-700 border-yellow-500/30",
  P3: "bg-blue-500/15 text-blue-600 border-blue-500/30",
};
const STATUS_COLORS: Record<Status, string> = {
  open: "bg-red-500/15 text-red-600 border-red-500/30",
  in_progress: "bg-amber-500/15 text-amber-600 border-amber-500/30",
  fixed: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
  validated: "bg-green-600/15 text-green-700 border-green-600/30",
  accepted: "bg-slate-500/15 text-slate-600 border-slate-500/30",
  not_applicable: "bg-zinc-500/15 text-zinc-600 border-zinc-500/30",
  pending_external: "bg-blue-500/15 text-blue-600 border-blue-500/30",
};
const STATUS_LABEL: Record<Status, string> = {
  open: "Aberto", in_progress: "Em correção", fixed: "Corrigido",
  validated: "Validado", accepted: "Aceito como risco",
  not_applicable: "Não aplicável", pending_external: "Pendente (externo)",
};
const STATUS_ORDER: Status[] = [
  "open", "in_progress", "fixed", "validated",
  "pending_external", "accepted", "not_applicable",
];

type FilterState = {
  priority: Priority | "all";
  status: Status | "all";
  category: string;
  search: string;
  onlyRemediated: boolean;
};
const EMPTY_FILTER: FilterState = {
  priority: "all", status: "all", category: "all", search: "", onlyRemediated: false,
};

export default function AuditoriaSegurancaPage() {
  const { user, role, loading: userLoading } = useCurrentUser();
  const isAdmin = role === "administrador";

  const [findings, setFindings] = useState<Finding[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [logs, setLogs] = useState<RemediationLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [tab, setTab] = useState("overview");
  const [filter, setFilter] = useState<FilterState>(EMPTY_FILTER);
  const [fixTarget, setFixTarget] = useState<Finding | null>(null);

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
  useEffect(() => { if (isAdmin) loadAll(); }, [isAdmin]);

  const stats = useMemo(() => {
    const total = findings.length;
    const byStatus: Record<Status, number> = {
      open: 0, in_progress: 0, fixed: 0, validated: 0,
      accepted: 0, not_applicable: 0, pending_external: 0,
    };
    const byPriority: Record<Priority, number> = { P0: 0, P1: 0, P2: 0, P3: 0 };
    findings.forEach((f) => { byStatus[f.status]++; byPriority[f.priority]++; });
    const remediated = byStatus.fixed + byStatus.validated;
    const pct = total === 0 ? 0 : Math.round((remediated / total) * 100);
    return { total, byStatus, byPriority, remediated, pct };
  }, [findings]);

  const categories = useMemo(
    () => Array.from(new Set(findings.map((f) => f.category))).sort(),
    [findings],
  );

  const filtered = useMemo(() => {
    return findings.filter((f) => {
      if (filter.priority !== "all" && f.priority !== filter.priority) return false;
      if (filter.status !== "all" && f.status !== filter.status) return false;
      if (filter.category !== "all" && f.category !== filter.category) return false;
      if (filter.onlyRemediated && f.status !== "fixed" && f.status !== "validated") return false;
      if (filter.search) {
        const q = filter.search.toLowerCase();
        if (!f.title.toLowerCase().includes(q) && !f.finding_code.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [findings, filter]);

  const applyStatusFilter = (s: Status) => {
    setFilter({ ...EMPTY_FILTER, status: s });
    setTab("findings");
  };
  const applyPriorityFilter = (p: Priority) => {
    setFilter({ ...EMPTY_FILTER, priority: p });
    setTab("findings");
  };
  const applyRemediatedFilter = () => {
    setFilter({ ...EMPTY_FILTER, onlyRemediated: true });
    setTab("findings");
  };
  const applyTotalFilter = () => {
    setFilter(EMPTY_FILTER);
    setTab("findings");
  };

  const updateStatus = async (finding: Finding, newStatus: Status, extraNote?: string) => {
    if (finding.status === newStatus && !extraNote) return;
    setUpdatingId(finding.id);
    const { error } = await supabase
      .from("security_audit_findings" as any)
      .update({ status: newStatus })
      .eq("id", finding.id);
    if (error) { toast.error("Falha ao atualizar status"); setUpdatingId(null); return; }
    await supabase.from("security_audit_remediation_logs" as any).insert({
      finding_id: finding.id,
      action: extraNote ? "fix_action" : "status_change",
      old_status: finding.status,
      new_status: newStatus,
      executed_by: user?.id,
      notes: extraNote ?? `Alterado via painel de Auditoria de Segurança`,
    });
    toast.success("Status atualizado");
    setUpdatingId(null);
    loadAll();
  };

  const exportCsv = () => {
    const header = ["Código", "Prioridade", "Título", "Categoria", "Status", "Recomendação", "Evidência", "Atualizado em"];
    const rows = filtered.map((f) => [
      f.finding_code, f.priority, f.title, f.category, STATUS_LABEL[f.status],
      f.recommendation ?? "", f.evidence ?? "", new Date(f.updated_at).toLocaleString("pt-BR"),
    ]);
    const escape = (v: string) => `"${String(v).replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
    const csv = [header, ...rows].map((r) => r.map(escape).join(";")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `auditoria-seguranca-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exportado ${filtered.length} achado(s)`);
  };

  const hasActiveFilter =
    filter.priority !== "all" || filter.status !== "all" ||
    filter.category !== "all" || filter.search !== "" || filter.onlyRemediated;

  if (userLoading) {
    return <div className="flex items-center justify-center p-12"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  }
  if (!isAdmin) {
    return (
      <div className="p-8">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ShieldAlert className="h-5 w-5" /> Acesso restrito</CardTitle>
            <CardDescription>Esta área é exclusiva para administradores do sistema.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 space-y-6">
      <LgpdSubnav />
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
            <ShieldAlert className="h-7 w-7 text-primary" /> Auditoria de Segurança
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Painel de governança. Clique nos cartões e badges para filtrar achados.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportCsv} disabled={loading || filtered.length === 0}>
            <Download className="h-4 w-4 mr-2" /> Exportar CSV
          </Button>
          <Button variant="outline" onClick={loadAll} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} /> Atualizar
          </Button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="overview"><Activity className="h-4 w-4 mr-1" /> Visão geral</TabsTrigger>
          <TabsTrigger value="findings"><ClipboardList className="h-4 w-4 mr-1" /> Achados</TabsTrigger>
          <TabsTrigger value="plan"><FileText className="h-4 w-4 mr-1" /> Plano de ação</TabsTrigger>
          <TabsTrigger value="schedule"><CalendarClock className="h-4 w-4 mr-1" /> Agenda</TabsTrigger>
          <TabsTrigger value="logs">Logs</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard label="Total de achados" value={stats.total} onClick={applyTotalFilter} />
            <StatCard label="Corrigidos / Validados" value={stats.remediated} sub={`${stats.pct}%`} onClick={applyRemediatedFilter} tone="success" />
            <StatCard label="P0 pendentes" value={stats.byPriority.P0} tone="danger" onClick={() => applyPriorityFilter("P0")} />
            <StatCard label="P1 abertos" value={stats.byPriority.P1} tone="warning" onClick={() => applyPriorityFilter("P1")} />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Distribuição por status</CardTitle>
              <CardDescription>Clique em um status para filtrar a lista de achados.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {STATUS_ORDER.map((s) => (
                <button
                  key={s}
                  onClick={() => applyStatusFilter(s)}
                  className="text-left rounded-lg border p-3 hover:bg-accent hover:border-primary transition-colors focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <div className="text-xs text-muted-foreground">{STATUS_LABEL[s]}</div>
                  <div className="text-2xl font-semibold">{stats.byStatus[s]}</div>
                </button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Última execução</CardTitle></CardHeader>
            <CardContent>
              {runs[0] ? (
                <div className="space-y-1 text-sm">
                  <div><strong>Iniciada:</strong> {new Date(runs[0].started_at).toLocaleString("pt-BR")}</div>
                  <div><strong>Status:</strong> {runs[0].status}</div>
                  <div><strong>Modo:</strong> {runs[0].mode}</div>
                  <div><strong>Resumo:</strong> {runs[0].summary}</div>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {(["P0","P1","P2","P3"] as Priority[]).map((p) => (
                      <button key={p} onClick={() => applyPriorityFilter(p)}>
                        <Badge className={`${PRIORITY_COLORS[p]} cursor-pointer hover:opacity-80`}>
                          {p}: {runs[0][`${p.toLowerCase()}_count` as keyof Run] as number}
                        </Badge>
                      </button>
                    ))}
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
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <CardTitle>Achados ({filtered.length}{hasActiveFilter && ` de ${findings.length}`})</CardTitle>
                  <CardDescription>
                    Use "Corrigir" para ver instruções e marcar como corrigido. Cada alteração é registrada em Logs.
                  </CardDescription>
                </div>
                {hasActiveFilter && (
                  <Button variant="ghost" size="sm" onClick={() => setFilter(EMPTY_FILTER)}>
                    <X className="h-4 w-4 mr-1" /> Limpar filtros
                  </Button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mt-3">
                <div className="md:col-span-2">
                  <Input placeholder="Buscar por código ou título..." value={filter.search}
                    onChange={(e) => setFilter((s) => ({ ...s, search: e.target.value }))} />
                </div>
                <Select value={filter.priority} onValueChange={(v) => setFilter((s) => ({ ...s, priority: v as any }))}>
                  <SelectTrigger><SelectValue placeholder="Prioridade" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas as prioridades</SelectItem>
                    {(["P0","P1","P2","P3"] as Priority[]).map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={filter.status} onValueChange={(v) => setFilter((s) => ({ ...s, status: v as any }))}>
                  <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos os status</SelectItem>
                    {STATUS_ORDER.map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={filter.category} onValueChange={(v) => setFilter((s) => ({ ...s, category: v }))}>
                  <SelectTrigger><SelectValue placeholder="Categoria" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas as categorias</SelectItem>
                    {categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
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
                    <TableHead className="text-right">Ação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length === 0 && (
                    <TableRow><TableCell colSpan={6} className="text-center text-sm text-muted-foreground py-8">
                      Nenhum achado encontrado com os filtros atuais.
                    </TableCell></TableRow>
                  )}
                  {filtered.map((f) => (
                    <TableRow key={f.id}>
                      <TableCell className="font-mono text-xs">{f.finding_code}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={`${PRIORITY_COLORS[f.priority]} cursor-pointer`}
                          onClick={() => applyPriorityFilter(f.priority)}>{f.priority}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{f.title}</div>
                        {f.recommendation && (
                          <div className="text-xs text-muted-foreground mt-1 line-clamp-2">{f.recommendation}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        <button className="hover:underline" onClick={() => setFilter((s) => ({ ...s, category: f.category }))}>
                          {f.category}
                        </button>
                      </TableCell>
                      <TableCell>
                        <Select value={f.status} onValueChange={(v) => updateStatus(f, v as Status)}
                          disabled={updatingId === f.id}>
                          <SelectTrigger className="w-[170px]">
                            <Badge variant="outline" className={STATUS_COLORS[f.status]}>{STATUS_LABEL[f.status]}</Badge>
                          </SelectTrigger>
                          <SelectContent>
                            {STATUS_ORDER.map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="outline" onClick={() => setFixTarget(f)}>
                          <Wrench className="h-4 w-4 mr-1" /> Corrigir
                        </Button>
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
                      <button onClick={() => applyPriorityFilter(p)}>
                        <Badge className={`${PRIORITY_COLORS[p]} cursor-pointer hover:opacity-80`}>{p}</Badge>
                      </button>
                      <span className="text-sm text-muted-foreground">{items.length} item(ns)</span>
                    </div>
                    <ul className="space-y-2 pl-4">
                      {items.map((f) => (
                        <li key={f.id} className="text-sm flex items-center gap-2">
                          <span className="font-mono text-xs">{f.finding_code}</span>
                          <span className="font-medium">{f.title}</span>
                          <Badge variant="outline" className={`${STATUS_COLORS[f.status]} text-xs`}>{STATUS_LABEL[f.status]}</Badge>
                          <Button size="sm" variant="ghost" onClick={() => setFixTarget(f)}>
                            <Wrench className="h-3 w-3" />
                          </Button>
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
              <CardDescription>Correções automáticas exigem aprovação explícita.</CardDescription>
            </CardHeader>
            <CardContent>
              {schedules.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma agenda configurada.</p>
              ) : (
                <Table>
                  <TableHeader><TableRow>
                    <TableHead>Nome</TableHead><TableHead>Frequência</TableHead><TableHead>Dia</TableHead>
                    <TableHead>Horário</TableHead><TableHead>Ativa</TableHead><TableHead>Aprovação</TableHead>
                  </TableRow></TableHeader>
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
                  <TableHeader><TableRow>
                    <TableHead>Data</TableHead><TableHead>Ação</TableHead>
                    <TableHead>Status anterior</TableHead><TableHead>Novo status</TableHead>
                    <TableHead>Notas</TableHead>
                  </TableRow></TableHeader>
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

      <Dialog open={!!fixTarget} onOpenChange={(o) => !o && setFixTarget(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Wrench className="h-5 w-5 text-primary" />
              Corrigir: {fixTarget?.finding_code}
            </DialogTitle>
            <DialogDescription>{fixTarget?.title}</DialogDescription>
          </DialogHeader>
          {fixTarget && (
            <div className="space-y-4 text-sm">
              <div className="flex gap-2">
                <Badge className={PRIORITY_COLORS[fixTarget.priority]}>{fixTarget.priority}</Badge>
                <Badge variant="outline" className={STATUS_COLORS[fixTarget.status]}>{STATUS_LABEL[fixTarget.status]}</Badge>
                <Badge variant="outline">{fixTarget.category}</Badge>
              </div>
              <div>
                <div className="font-semibold mb-1">Como corrigir</div>
                <div className="rounded-lg border bg-muted/40 p-3 whitespace-pre-wrap">
                  {fixTarget.recommendation || "Nenhuma recomendação registrada. Consulte a documentação em docs/ ou o responsável de segurança."}
                </div>
              </div>
              {fixTarget.evidence && (
                <div>
                  <div className="font-semibold mb-1">Evidência</div>
                  <div className="rounded-lg border bg-muted/40 p-3 text-xs font-mono whitespace-pre-wrap">{fixTarget.evidence}</div>
                </div>
              )}
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
                <strong>Modo correção supervisionada:</strong> por segurança, as correções são aplicadas manualmente
                pelo desenvolvedor conforme as instruções acima. Após executar, marque abaixo como corrigido — a ação
                fica registrada nos Logs de auditoria.
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setFixTarget(null)}>Fechar</Button>
            {fixTarget && fixTarget.status !== "fixed" && fixTarget.status !== "validated" && (
              <>
                <Button variant="secondary" disabled={updatingId === fixTarget.id}
                  onClick={async () => { await updateStatus(fixTarget, "in_progress", "Marcado em correção pelo painel"); setFixTarget(null); }}>
                  Marcar em correção
                </Button>
                <Button disabled={updatingId === fixTarget.id}
                  onClick={async () => { await updateStatus(fixTarget, "fixed", "Marcado como corrigido pelo painel"); setFixTarget(null); }}>
                  Marcar como corrigido
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatCard({
  label, value, sub, tone, onClick,
}: { label: string; value: number; sub?: string; tone?: "danger" | "warning" | "success"; onClick?: () => void }) {
  const toneCls =
    tone === "danger" ? "text-red-600" :
    tone === "warning" ? "text-orange-600" :
    tone === "success" ? "text-emerald-600" : "";
  return (
    <Card
      className={onClick ? "cursor-pointer hover:border-primary transition-colors" : ""}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === "Enter") onClick(); } : undefined}
    >
      <CardContent className="pt-6">
        <div className="text-xs text-muted-foreground flex items-center gap-1">
          {label} {onClick && <Filter className="h-3 w-3 opacity-50" />}
        </div>
        <div className={`text-3xl font-bold ${toneCls}`}>{value}</div>
        {sub && <div className="text-xs text-muted-foreground mt-1">{sub}</div>}
      </CardContent>
    </Card>
  );
}
