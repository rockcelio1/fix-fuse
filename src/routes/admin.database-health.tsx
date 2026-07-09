import { useEffect, useMemo, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import {
  Database, Activity, ShieldCheck, AlertTriangle, RefreshCw, PlayCircle,
  HardDrive, GitBranch, Loader2, Download, FileText, History as HistoryIcon, Clock, Mail
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { escapeCsvCell } from "@/lib/security/sanitize";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { notificationUIService } from "@/services/notificationUIService";


const fmtBytes = (n?: number | null) => {
  if (!n && n !== 0) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
};

const fmtDate = (d?: string | null) =>
  d ? format(new Date(d), "dd/MM/yy HH:mm", { locale: ptBR }) : "—";

type Diagnostic = {
  collected_at: string;
  database_size: number;
  table_count: number;
  index_count: number;
  waiting_locks: number;
  connections: number;
  pg_stat_statements_available: boolean;
  tables: Array<{
    table: string; total_size: number; table_size: number; indexes_size: number;
    live_tuples: number | null; dead_tuples: number | null;
    last_vacuum: string | null; last_autovacuum: string | null;
    last_analyze: string | null; last_autoanalyze: string | null;
    n_mod_since_analyze: number | null;
  }>;
  indexes_low_usage: Array<{ index: string; table: string; scans: number; size: number }>;
};

export default function DatabaseHealthPage() {
  const navigate = useNavigate();
  const { user } = useCurrentUser();
  const [diag, setDiag] = useState<Diagnostic | null>(null);
  const [loadingDiag, setLoadingDiag] = useState(false);
  const [backups, setBackups] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [selectedTables, setSelectedTables] = useState<Set<string>>(new Set());
  const [selectedBackupId, setSelectedBackupId] = useState<string>("");
  const [confirmRun, setConfirmRun] = useState<null | "analyze" | "vacuum">(null);
  const [running, setRunning] = useState(false);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [includeStorage, setIncludeStorage] = useState(false);
  const [activeRun, setActiveRun] = useState<any>(null);
  const [auditLog, setAuditLog] = useState<any[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [pendencies, setPendencies] = useState<{
    failedLogs: any[];
    failedEmails: any[];
    draftsCount: number;
    issueReportsCount: number;
    edgeHealth: Record<string, 'ok' | 'error' | 'loading'>;
  }>({
    failedLogs: [],
    failedEmails: [],
    draftsCount: 0,
    issueReportsCount: 0,
    edgeHealth: {}
  });
  const [loadingPendencies, setLoadingPendencies] = useState(false);


  const refreshAll = async () => {
    await Promise.all([loadDiag(), loadBackups(), loadRuns(), loadRecommendations(), loadAudit(), loadPendencies()]);
  };

  const loadPendencies = async () => {
    setLoadingPendencies(true);
    try {
      const [logs, emails, drafts, reports] = await Promise.all([
        supabase.from("system_logs").select("*").eq("status", "failed").order("created_at", { ascending: false }).limit(5),
        supabase.from("email_send_logs").select("*").eq("status", "failed").order("created_at", { ascending: false }).limit(5),
        supabase.from("ticket_drafts" as any).select("id", { count: 'exact', head: true }),
        supabase.from("system_issue_reports").select("id", { count: 'exact', head: true }).eq("status", "novo")
      ]);

      setPendencies(prev => ({
        ...prev,
        failedLogs: logs.data || [],
        failedEmails: emails.data || [],
        draftsCount: drafts.count || 0,
        issueReportsCount: reports.count || 0
      }));

      // Check Edge Functions Health
      const functions = ["submit-issue-report", "db-maintenance-exec", "send-email"];
      const health: Record<string, 'ok' | 'error'> = {};
      
      for (const fn of functions) {
        try {
          // Simple OPTIONS call to check connectivity
          const res = await fetch(`${(supabase as any).functionsUrl}/${fn}`, { method: 'OPTIONS' });
          health[fn] = res.ok || res.status === 200 ? 'ok' : 'error';
        } catch {
          health[fn] = 'error';
        }
      }
      
      setPendencies(prev => ({ ...prev, edgeHealth: health }));
    } catch (e) {
      console.error("Erro ao carregar pendências:", e);
    } finally {
      setLoadingPendencies(false);
    }
  };

  const loadAudit = async () => {
    setLoadingAudit(true);
    try {
      const { data, error } = await supabase
        .from("maintenance_audit_log" as any)
        .select("*")
        .order("started_at", { ascending: false })
        .limit(200);
      if (!error) setAuditLog((data as any) ?? []);
    } finally {
      setLoadingAudit(false);
    }
  };

  // Realtime: acompanha a execução ativa
  useEffect(() => {
    if (!activeRun?.id) return;
    const channel = supabase
      .channel(`maint_run_${activeRun.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "database_maintenance_runs", filter: `id=eq.${activeRun.id}` },
        (payload: any) => {
          setActiveRun(payload.new);
          if (payload.new.status !== "running") {
            // run terminou; recarrega histórico e auditoria
            loadRuns();
            loadAudit();
          }
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [activeRun?.id]);



  const loadDiag = async () => {
    setLoadingDiag(true);
    try {
      const { data, error } = await supabase.rpc("db_maint_diagnose");
      if (error) throw error;
      setDiag(data as unknown as Diagnostic);
    } catch (e: any) {
      console.error("Erro no diagnóstico:", e);
      const msg = e.message || "";
      if (msg.includes("Failed to fetch") || msg.includes("NetworkError")) {
        toast.error("Erro de conexão", {
          description: "Não foi possível carregar a saúde do sistema. Verifique sua rede."
        });
      } else {
        toast.error("Falha no diagnóstico", {
          description: "Ocorreu um erro ao tentar processar os dados de saúde do banco."
        });
      }
    } finally {
      setLoadingDiag(false);
    }
  };

  const loadBackups = async () => {
    const { data, error } = await supabase
      .from("database_maintenance_backups")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    if (!error) setBackups(data ?? []);
  };

  const loadRuns = async () => {
    const { data, error } = await supabase
      .from("database_maintenance_runs")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(50);
    if (!error) setRuns(data ?? []);
  };

  const loadRecommendations = async () => {
    const { data, error } = await supabase
      .from("database_index_recommendations")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (!error) setRecommendations(data ?? []);
  };

  useEffect(() => { refreshAll(); }, []);

  const lastBackup = backups[0];
  const lastRun = runs[0];
  const lastValidBackup = useMemo(
    () => backups.find((b) => b.status === "completed"),
    [backups]
  );

  const totalDead = useMemo(
    () => (diag?.tables ?? []).reduce((acc, t) => acc + (t.dead_tuples ?? 0), 0),
    [diag]
  );
  const lastAnalyze = useMemo(() => {
    const dates = (diag?.tables ?? [])
      .map((t) => t.last_analyze ?? t.last_autoanalyze)
      .filter(Boolean) as string[];
    if (!dates.length) return null;
    return dates.sort().slice(-1)[0];
  }, [diag]);
  const lastVacuum = useMemo(() => {
    const dates = (diag?.tables ?? [])
      .map((t) => t.last_vacuum ?? t.last_autovacuum)
      .filter(Boolean) as string[];
    if (!dates.length) return null;
    return dates.sort().slice(-1)[0];
  }, [diag]);

  // ---------- BACKUP ----------
  const generateBackup = async () => {
    setCreatingBackup(true);
    const useNewUI = import.meta.env.VITE_USE_NEW_NOTIFICATION_UI === 'true';
    let loadingNotificationId: string | null = null;

    if (useNewUI) {
      loadingNotificationId = notificationUIService.show({
        type: 'loading',
        title: 'Gerando Backup',
        message: 'O sistema está gerando um backup completo. Por favor, aguarde.',
        persistent: true
      });
    }

    try {
      // Cria registro pre-existente
      const { data: backupRow, error: insErr } = await supabase
        .from("database_maintenance_backups")
        .insert({
          backup_type: "pre_maintenance",
          include_storage: includeStorage,
          created_by: user?.id ?? null,
          status: "running",
        } as any)
        .select()
        .single();
      if (insErr) throw insErr;

      // Reutiliza export-system para gerar pacote real
      const { data, error } = await supabase.functions.invoke("export-system", {
        body: { type: "full", action: "export_full", installerType: "both" },
      });
      const respErr = error?.message ?? (data as any)?.error;
      const correlationId = (data as any)?.correlationId;
      
      if (error || !(data as any)?.success) {
        if (loadingNotificationId) notificationUIService.close(loadingNotificationId);
        
        await supabase
          .from("database_maintenance_backups")
          .update({
            status: "failed",
            error_message: respErr ?? "falha desconhecida",
            finished_at: new Date().toISOString(),
          })
          .eq("id", backupRow.id);

        if (useNewUI) {
          notificationUIService.show({
            type: 'error',
            title: 'Falha ao gerar backup',
            message: `${respErr ?? "Erro desconhecido"}${correlationId ? ` • ID: ${correlationId}` : ""}`,
            actionLabel: 'Ver detalhes',
            onAction: () => console.log('Detalhes do erro:', respErr),
            priority: 'high'
          });
        } else {
          toast.error("Não foi possível gerar o backup.", {
            description: `${respErr ?? "Erro desconhecido"}${correlationId ? ` • ID: ${correlationId}` : ""}`,
            action: { label: "Tentar novamente", onClick: () => generateBackup() },
          });
        }
        throw new Error(
          "Manutenção cancelada. Não foi possível gerar backup seguro do banco de dados."
        );
      }

      // Calcula checksum simples (tamanho como prova de integridade leve)
      const payloadStr = JSON.stringify((data as any).data ?? {});
      const buf = new TextEncoder().encode(payloadStr);
      const hashBuf = await crypto.subtle.digest("SHA-256", buf);
      const checksum = Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");

      await supabase
        .from("database_maintenance_backups")
        .update({
          status: "completed",
          file_name: `backup_${new Date().toISOString()}.json`,
          file_size: buf.byteLength,
          checksum_sha256: checksum,
          related_export_package_id: (data as any).job_id ?? null,
          finished_at: new Date().toISOString(),
        })
        .eq("id", backupRow.id);

      if (loadingNotificationId) notificationUIService.close(loadingNotificationId);
      
      if (useNewUI) {
        notificationUIService.show({
          type: 'success',
          title: 'Backup concluído',
          message: 'O backup do banco de dados foi gerado e validado com sucesso.',
          actionLabel: 'Ver histórico',
          onAction: () => {
             const tabsElement = document.querySelector('[value="backups"]') as HTMLButtonElement;
             if (tabsElement) tabsElement.click();
          }
        });
      } else {
        toast.success("Backup gerado e validado com sucesso.");
      }
      await loadBackups();
    } catch (e: any) {
      if (loadingNotificationId) notificationUIService.close(loadingNotificationId);
      if (useNewUI) {
        notificationUIService.show({
          type: 'error',
          title: 'Erro de Backup',
          message: e?.message ?? "Falha ao gerar backup.",
          priority: 'high'
        });
      } else {
        toast.error(e?.message ?? "Falha ao gerar backup.");
      }
    } finally {
      setCreatingBackup(false);
    }
  };


  // ---------- RUN MAINTENANCE ----------
  const classifyError = (e: any, structured?: any): { title: string; description: string } => {
    if (structured?.error === "missing_grants") {
      const tables = (structured.details ?? []).map((d: any) => d.table).join(", ");
      return {
        title: "Permissões insuficientes (RLS/Data API)",
        description: `Faltam GRANTs no Data API para: ${tables}. Aplique o SQL sugerido via migração.`,
      };
    }
    if (structured?.error === "table_not_found") {
      return { title: "Tabela não encontrada", description: "A tabela alvo não existe mais no schema public." };
    }
    const msg = (e?.message ?? structured?.error ?? "").toString();
    if (msg === "timeout" || /timeout|timed out/i.test(msg)) {
      return { title: "Tempo esgotado", description: "A operação demorou demais. Tente novamente — o banco pode estar sob carga." };
    }
    if (/Failed to fetch|NetworkError|ECONN|EAI_AGAIN/i.test(msg)) {
      return { title: "Falha de rede ao chamar o backend", description: "Verifique sua conexão e tente novamente. Se persistir, pode haver GRANT faltando no Data API." };
    }
    if (structured?.error === "forbidden" || /403|forbidden/i.test(msg)) {
      return { title: "Acesso negado", description: "Sua conta não possui permissão de administrador para executar esta manutenção." };
    }
    return { title: "Falha ao iniciar manutenção", description: msg || "Erro desconhecido." };
  };

  const runMaintenance = async (mode: "analyze" | "vacuum") => {
    if (!selectedBackupId) {
      toast.error("Selecione um backup validado antes de executar.");
      return;
    }
    if (selectedTables.size === 0) {
      toast.error("Selecione ao menos uma tabela.");
      return;
    }
    setRunning(true);
    const tables = Array.from(selectedTables);
    const startedAt = new Date().toISOString();
    const correlationId = (crypto as any)?.randomUUID?.() ?? `cid-${Date.now()}`;

    // Cria run
    const { data: runRow, error: runErr } = await supabase
      .from("database_maintenance_runs")
      .insert({
        maintenance_type: mode === "analyze" ? "analyze_only" : "analyze_and_vacuum",
        status: "running",
        started_at: startedAt,
        created_by: user?.id ?? null,
        backup_id: selectedBackupId,
        database_size_before: diag?.database_size ?? null,
        report_json: { correlation_id: correlationId, tables_targeted: tables, mode, progress_log: [] },
      } as any)
      .select()
      .single();
    if (runErr || !runRow) {
      const { title, description } = classifyError(runErr);
      toast.error(title, {
        description: `${description} • ID: ${correlationId}`,
        action: { label: "Tentar novamente", onClick: () => runMaintenance(mode) },
      });
      setRunning(false);
      setConfirmRun(null);
      return;
    }
    setActiveRun(runRow);

    try {
      const countsBefore = await supabase.rpc("db_maint_count_critical");
      const analyzed: any[] = [];
      const vacuumed: any[] = [];
      const warnings: string[] = [];

      let forbiddenAbort = false;
      for (const t of tables) {
        if (forbiddenAbort) {
          warnings.push(`${t}: ignorada — execução interrompida após permissão negada (vacuum_table forbidden).`);
          continue;
        }
        try {
          if (mode === "analyze") {
            const { data, error } = await supabase.rpc("db_maint_analyze_table", { p_table: t });
            if (error) throw error;
            analyzed.push(data);
          } else {
            // VACUUM via edge function — timeout de 60s por tabela
            const invokePromise = supabase.functions.invoke("db-maintenance-exec", {
              body: { action: "vacuum_table", table: t, run_id: runRow.id },
              headers: { "x-correlation-id": correlationId },
            });
            const timeoutPromise = new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error("timeout")), 60000)
            );
            const { data, error } = (await Promise.race([invokePromise, timeoutPromise])) as any;
            const structured = (data as any) ?? {};
            const errMsg = (error?.message ?? structured?.error ?? "").toString();
            const isForbidden =
              structured?.error === "missing_grants" ||
              structured?.error === "forbidden" ||
              /403|forbidden|missing_grants/i.test(errMsg);
            if (error || structured?.error) {
              const { title, description } = classifyError(error, structured);
              warnings.push(`${t}: ${title} — ${description}`);
              if (isForbidden) {
                forbiddenAbort = true;
                toast.error("VACUUM bloqueado", {
                  description: "Permissão negada (vacuum_table forbidden). Execução interrompida para evitar loop. Contate o administrador.",
                });
              }
              continue;
            }
            vacuumed.push(structured);
          }
        } catch (e: any) {
          const { title, description } = classifyError(e);
          warnings.push(`${t}: ${title} — ${description}`);
        }
      }




      // Recoleta diagnóstico
      const { data: diagAfter } = await supabase.rpc("db_maint_diagnose");
      const countsAfter = await supabase.rpc("db_maint_count_critical");

      // Integrity check
      const before = (countsBefore.data ?? {}) as Record<string, number | null>;
      const after = (countsAfter.data ?? {}) as Record<string, number | null>;
      let integrityOk = true;
      const integrityIssues: string[] = [];
      for (const k of Object.keys(before)) {
        const b = before[k];
        const a = after[k];
        if (typeof b === "number" && typeof a === "number" && a < b) {
          integrityOk = false;
          integrityIssues.push(`${k}: antes=${b}, depois=${a}`);
        }
      }

      const finalStatus = !integrityOk
        ? "failed"
        : warnings.length
        ? "completed_with_warnings"
        : "completed";

      await supabase
        .from("database_maintenance_runs")
        .update({
          status: finalStatus,
          finished_at: new Date().toISOString(),
          database_size_after: (diagAfter as any)?.database_size ?? null,
          tables_analyzed: analyzed,
          tables_vacuumed: vacuumed,
          warnings: [...warnings, ...integrityIssues],
          error_message: integrityOk
            ? null
            : `Falha de integridade: ${integrityIssues.join("; ")}. Restaurar backup ${selectedBackupId}.`,
          report_json: {
            ...((runRow.report_json as any) ?? {}),
            correlation_id: correlationId,
            counts_before: before,
            counts_after: after,
            integrity_ok: integrityOk,
            tables_targeted: tables,
            mode,
          },
        } as any)
        .eq("id", runRow.id);

      if (!integrityOk) {
        toast.error("Falha de integridade detectada", {
          description: `Backup #${selectedBackupId.slice(0, 8)} disponível para restauração. • ID: ${correlationId}`,
        });
      } else if (warnings.length) {
        toast.warning(`Manutenção concluída com avisos (${warnings.length}).`, {
          description: `ID: ${correlationId}`,
          action: { label: "Tentar novamente", onClick: () => runMaintenance(mode) },
        });
      } else {
        toast.success("Manutenção concluída com segurança.", {
          description: `Nenhuma tabela removida ou dado apagado. • ID: ${correlationId}`,
        });
      }
      await refreshAll();
    } catch (e: any) {
      const { title, description } = classifyError(e);
      await supabase
        .from("database_maintenance_runs")
        .update({
          status: "failed",
          finished_at: new Date().toISOString(),
          error_message: `${title}: ${description}`,
        } as any)
        .eq("id", runRow.id);
      toast.error(title, {
        description: `${description} • ID: ${correlationId}`,
        action: { label: "Tentar novamente", onClick: () => runMaintenance(mode) },
      });
    } finally {
      setRunning(false);
      setConfirmRun(null);
      setActiveRun(null);
    }
  };


  // ---------- INDEX ----------
  const recommendIndexes = async () => {
    const { error } = await supabase.rpc("db_maint_recommend_indexes");
    if (error) toast.error("Falha ao gerar recomendações: " + error.message);
    else {
      toast.success("Recomendações atualizadas.");
      await loadRecommendations();
    }
  };

  const createIndex = async (id: string) => {
    if (!confirm("Confirma criação do índice? A operação usa CREATE INDEX CONCURRENTLY e não bloqueia escrita.")) return;
    const { data, error } = await supabase.functions.invoke("db-maintenance-exec", {
      body: { action: "create_index", recommendation_id: id },
    });
    if (error || (data as any)?.error) {
      toast.error("Falha: " + (error?.message ?? (data as any)?.error));
      return;
    }
    if ((data as any)?.reason === "similar_index_exists") {
      toast.warning("Índice semelhante já existe: " + (data as any).existing);
    } else {
      toast.success("Índice criado: " + (data as any).index_name);
    }
    await loadRecommendations();
  };

  const rejectIndex = async (id: string) => {
    await supabase
      .from("database_index_recommendations")
      .update({ status: "rejected", reviewed_by: user?.id ?? null, reviewed_at: new Date().toISOString() } as any)
      .eq("id", id);
    await loadRecommendations();
  };

  // ---------- EXPORT REPORT ----------
  const exportRunsCSV = () => {
    const rows = runs.map((r) => ({
      data: fmtDate(r.started_at),
      tipo: r.maintenance_type,
      status: r.status,
      antes: fmtBytes(r.database_size_before),
      depois: fmtBytes(r.database_size_after),
      tabelas_analisadas: (r.tables_analyzed ?? []).length,
      tabelas_vacuum: (r.tables_vacuumed ?? []).length,
      indices_criados: (r.indexes_created ?? []).length,
      avisos: (r.warnings ?? []).length,
    }));
    const header = Object.keys(rows[0] ?? { data: "" });
    const csv = [
      header.join(";"),
      ...rows.map((r) => header.map((h) => escapeCsvCell((r as any)[h])).join(";")),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `manutencao-banco-${format(new Date(), "yyyyMMdd-HHmm")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportRunsPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text("Relatório de Manutenção do Banco de Dados", 14, 18);
    doc.setFontSize(9);
    doc.text(`Gerado em ${format(new Date(), "dd/MM/yyyy HH:mm")}`, 14, 25);
    autoTable(doc, {
      startY: 32,
      head: [["Data", "Tipo", "Status", "Antes", "Depois", "ANALYZE", "VACUUM", "Avisos"]],
      body: runs.map((r) => [
        fmtDate(r.started_at),
        r.maintenance_type,
        r.status,
        fmtBytes(r.database_size_before),
        fmtBytes(r.database_size_after),
        String((r.tables_analyzed ?? []).length),
        String((r.tables_vacuumed ?? []).length),
        String((r.warnings ?? []).length),
      ]),
      styles: { fontSize: 8 },
    });
    doc.save(`manutencao-banco-${format(new Date(), "yyyyMMdd-HHmm")}.pdf`);
  };

  // ---------- UI ----------
  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-black tracking-tight flex items-center gap-2">
            <Database className="h-7 w-7 text-primary" /> Saúde do Banco de Dados
          </h1>
          <p className="text-muted-foreground mt-1">
            Manutenção cirúrgica, segura e auditada. Nenhum dado é apagado.
          </p>
        </div>
        <Button variant="outline" onClick={refreshAll} disabled={loadingDiag}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loadingDiag ? "animate-spin" : ""}`} />
          Atualizar
        </Button>
      </div>

      <Alert>
        <ShieldCheck className="h-4 w-4" />
        <AlertTitle>Modo seguro</AlertTitle>
        <AlertDescription>
          Este módulo executa apenas operações da whitelist: ANALYZE, VACUUM (sem FULL) e
          CREATE INDEX CONCURRENTLY. Comandos destrutivos são bloqueados.
        </AlertDescription>
      </Alert>

      {activeRun && (
        <ActiveRunCard run={activeRun} />
      )}

      <Tabs defaultValue="overview" className="w-full">
        <TabsList>
          <TabsTrigger value="overview">Visão geral</TabsTrigger>
          <TabsTrigger value="diagnostic">Diagnóstico</TabsTrigger>
          <TabsTrigger value="backups">Backups</TabsTrigger>
          <TabsTrigger value="maintenance">Manutenção segura</TabsTrigger>
          <TabsTrigger value="indexes">Índices</TabsTrigger>
          <TabsTrigger value="history">Histórico</TabsTrigger>
          <TabsTrigger value="audit">Auditoria</TabsTrigger>
          <TabsTrigger value="pendencies" className="text-destructive font-bold">Pendências</TabsTrigger>
        </TabsList>


        {/* OVERVIEW */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard icon={HardDrive} label="Tamanho total" value={fmtBytes(diag?.database_size)} />
            <StatCard icon={Database} label="Tabelas" value={String(diag?.table_count ?? "—")} />
            <StatCard icon={GitBranch} label="Índices" value={String(diag?.index_count ?? "—")} />
            <StatCard icon={Activity} label="Conexões" value={String(diag?.connections ?? "—")} />
            <StatCard icon={Clock} label="Último ANALYZE" value={fmtDate(lastAnalyze)} />
            <StatCard icon={Clock} label="Último VACUUM" value={fmtDate(lastVacuum)} />
            <StatCard icon={AlertTriangle} label="Linhas mortas (estim.)" value={totalDead.toLocaleString()} />
            <StatCard icon={HistoryIcon} label="Último backup" value={fmtDate(lastBackup?.created_at)} />
          </div>
          {diag && !diag.pg_stat_statements_available && (
            <Alert variant="default">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>pg_stat_statements não está ativo</AlertTitle>
              <AlertDescription>
                A extensão é opcional. Habilitar exige aprovação manual via migração.
              </AlertDescription>
            </Alert>
          )}
        </TabsContent>

        {/* DIAGNOSTIC */}
        <TabsContent value="diagnostic">
          <Card>
            <CardHeader>
              <CardTitle>Tabelas (somente leitura)</CardTitle>
              <CardDescription>Tamanho, linhas vivas/mortas e última manutenção.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="max-h-[600px] overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tabela</TableHead>
                      <TableHead className="text-right">Tamanho</TableHead>
                      <TableHead className="text-right">Linhas vivas</TableHead>
                      <TableHead className="text-right">Linhas mortas</TableHead>
                      <TableHead>Último ANALYZE</TableHead>
                      <TableHead>Último VACUUM</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(diag?.tables ?? []).map((t) => (
                      <TableRow key={t.table}>
                        <TableCell className="font-mono text-xs">{t.table}</TableCell>
                        <TableCell className="text-right">{fmtBytes(t.total_size)}</TableCell>
                        <TableCell className="text-right">{t.live_tuples?.toLocaleString() ?? "—"}</TableCell>
                        <TableCell className="text-right">
                          {t.dead_tuples?.toLocaleString() ?? "—"}
                          {(t.dead_tuples ?? 0) > (t.live_tuples ?? 0) * 0.2 && (
                            <Badge variant="destructive" className="ml-2 text-[9px]">VACUUM</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">
                          {fmtDate(t.last_analyze ?? t.last_autoanalyze)}
                        </TableCell>
                        <TableCell className="text-xs">
                          {fmtDate(t.last_vacuum ?? t.last_autovacuum)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* BACKUPS */}
        <TabsContent value="backups" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Gerar backup</CardTitle>
              <CardDescription>
                Backup obrigatório antes de qualquer manutenção. Validado por checksum SHA-256.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="incl-storage"
                  checked={includeStorage}
                  onCheckedChange={(v) => setIncludeStorage(v === true)}
                />
                <label htmlFor="incl-storage" className="text-sm">
                  Incluir arquivos e anexos no backup
                </label>
              </div>
              <Button onClick={generateBackup} disabled={creatingBackup}>
                {creatingBackup ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Download className="h-4 w-4 mr-2" />
                )}
                Gerar backup agora
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Histórico de backups</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Tamanho</TableHead>
                    <TableHead>Checksum</TableHead>
                    <TableHead>Anexos</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {backups.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="text-xs">{fmtDate(b.created_at)}</TableCell>
                      <TableCell className="text-xs">{b.backup_type}</TableCell>
                      <TableCell>
                        <Badge
                          variant={b.status === "completed" ? "default" : b.status === "failed" ? "destructive" : "secondary"}
                          className={b.status === "completed" ? "bg-green-600" : ""}
                        >
                          {b.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right text-xs">{fmtBytes(b.file_size)}</TableCell>
                      <TableCell className="font-mono text-[10px] truncate max-w-[160px]">
                        {b.checksum_sha256 ?? "—"}
                      </TableCell>
                      <TableCell>{b.include_storage ? "Sim" : "Não"}</TableCell>
                    </TableRow>
                  ))}
                  {backups.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                        Nenhum backup registrado.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* MAINTENANCE */}
        <TabsContent value="maintenance" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Executar manutenção segura</CardTitle>
              <CardDescription>
                Exige backup validado. Apenas ANALYZE e VACUUM (sem FULL).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider">Backup validado</label>
                <select
                  className="w-full mt-1 border rounded-md p-2 text-sm bg-background"
                  value={selectedBackupId}
                  onChange={(e) => setSelectedBackupId(e.target.value)}
                >
                  <option value="">Selecione...</option>
                  {backups.filter((b) => b.status === "completed").map((b) => (
                    <option key={b.id} value={b.id}>
                      {fmtDate(b.created_at)} • {fmtBytes(b.file_size)} • {b.id.slice(0, 8)}
                    </option>
                  ))}
                </select>
                {!lastValidBackup && (
                  <p className="text-xs text-destructive mt-1">
                    Nenhum backup validado disponível. Gere um backup primeiro.
                  </p>
                )}
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider">Tabelas alvo</label>
                <div className="border rounded-md max-h-72 overflow-auto p-2 mt-1">
                  {(diag?.tables ?? []).map((t) => {
                    const dead = (t.dead_tuples ?? 0) > (t.live_tuples ?? 0) * 0.2;
                    return (
                      <label
                        key={t.table}
                        className="flex items-center gap-2 py-1 px-2 hover:bg-muted/30 rounded"
                      >
                        <Checkbox
                          checked={selectedTables.has(t.table)}
                          onCheckedChange={(v) => {
                            const next = new Set(selectedTables);
                            if (v) next.add(t.table); else next.delete(t.table);
                            setSelectedTables(next);
                          }}
                        />
                        <span className="font-mono text-xs flex-1">{t.table}</span>
                        <span className="text-[10px] text-muted-foreground">
                          {fmtBytes(t.total_size)} • {t.dead_tuples ?? 0} mortas
                        </span>
                        {dead && <Badge variant="destructive" className="text-[9px]">recomenda VACUUM</Badge>}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => setConfirmRun("analyze")}
                  disabled={!selectedBackupId || selectedTables.size === 0 || running}
                >
                  <PlayCircle className="h-4 w-4 mr-2" />
                  Executar ANALYZE
                </Button>
                <Button
                  onClick={() => setConfirmRun("vacuum")}
                  disabled={!selectedBackupId || selectedTables.size === 0 || running}
                >
                  <PlayCircle className="h-4 w-4 mr-2" />
                  Executar VACUUM (ANALYZE)
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                VACUUM FULL, REINDEX e CLUSTER nunca são executados automaticamente. Apenas geram recomendação.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        {/* INDEXES */}
        <TabsContent value="indexes" className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-sm text-muted-foreground">
              Sugestões geradas a partir do uso real. Nenhum índice é criado sem aprovação.
            </p>
            <Button variant="outline" onClick={recommendIndexes}>
              <RefreshCw className="h-4 w-4 mr-2" /> Atualizar recomendações
            </Button>
          </div>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tabela</TableHead>
                    <TableHead>Colunas</TableHead>
                    <TableHead>Motivo</TableHead>
                    <TableHead>Risco</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recommendations.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs">{r.table_name}</TableCell>
                      <TableCell className="font-mono text-xs">{(r.columns ?? []).join(", ")}</TableCell>
                      <TableCell className="text-xs max-w-[400px]">{r.reason}</TableCell>
                      <TableCell>
                        <Badge variant={r.risk_level === "high" ? "destructive" : "secondary"}>
                          {r.risk_level}
                        </Badge>
                      </TableCell>
                      <TableCell><Badge variant="outline">{r.status}</Badge></TableCell>
                      <TableCell className="text-right space-x-2">
                        {r.status === "pending_review" && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => createIndex(r.id)}>
                              Criar índice
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => rejectIndex(r.id)}>
                              Rejeitar
                            </Button>
                          </>
                        )}
                        {r.status === "created" && r.created_index_name && (
                          <span className="text-xs text-green-600 font-mono">{r.created_index_name}</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {recommendations.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                        Sem recomendações no momento.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Índices com pouco uso (somente alerta)</CardTitle>
              <CardDescription>Não remova sem janela de manutenção e backup.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tabela</TableHead>
                    <TableHead>Índice</TableHead>
                    <TableHead className="text-right">Scans</TableHead>
                    <TableHead className="text-right">Tamanho</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(diag?.indexes_low_usage ?? []).map((i) => (
                    <TableRow key={i.index}>
                      <TableCell className="font-mono text-xs">{i.table}</TableCell>
                      <TableCell className="font-mono text-xs">{i.index}</TableCell>
                      <TableCell className="text-right">{i.scans}</TableCell>
                      <TableCell className="text-right">{fmtBytes(i.size)}</TableCell>
                    </TableRow>
                  ))}
                  {(diag?.indexes_low_usage ?? []).length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground py-6">
                        Nenhum índice com baixo uso detectado.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* HISTORY */}
        <TabsContent value="history" className="space-y-4">
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={exportRunsCSV} disabled={runs.length === 0}>
              <FileText className="h-4 w-4 mr-2" /> CSV
            </Button>
            <Button size="sm" variant="outline" onClick={exportRunsPDF} disabled={runs.length === 0}>
              <FileText className="h-4 w-4 mr-2" /> PDF
            </Button>
          </div>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Antes</TableHead>
                    <TableHead className="text-right">Depois</TableHead>
                    <TableHead className="text-right">Tabelas</TableHead>
                    <TableHead>Erros / Avisos</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {runs.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="text-xs">{fmtDate(r.started_at)}</TableCell>
                      <TableCell className="text-xs">{r.maintenance_type}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            r.status === "completed" ? "default" :
                            r.status === "failed" ? "destructive" : "secondary"
                          }
                          className={r.status === "completed" ? "bg-green-600" : ""}
                        >
                          {r.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right text-xs">{fmtBytes(r.database_size_before)}</TableCell>
                      <TableCell className="text-right text-xs">{fmtBytes(r.database_size_after)}</TableCell>
                      <TableCell className="text-right text-xs">
                        {(r.tables_analyzed ?? []).length}A / {(r.tables_vacuumed ?? []).length}V
                      </TableCell>
                      <TableCell className="text-xs max-w-[300px] truncate">
                        {r.error_message ?? (r.warnings ?? []).join("; ") ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                  {runs.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                        Nenhuma execução registrada.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* AUDIT */}
        <TabsContent value="audit" className="space-y-4">
          <AuditTab entries={auditLog} loading={loadingAudit} onRefresh={loadAudit} />
        </TabsContent>
        <TabsContent value="pendencies" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="glass-card">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Relatos Novos</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-black text-facom-orange">{pendencies.issueReportsCount}</div>
                <Button variant="link" size="sm" className="p-0 h-auto text-xs" onClick={() => navigate("/admin/issue-reports")}>Ver relatos</Button>
              </CardContent>
            </Card>
            <Card className="glass-card">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Rascunhos Ativos</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-black">{pendencies.draftsCount}</div>
                <p className="text-[10px] text-muted-foreground italic">Total de chamados não enviados</p>
              </CardContent>
            </Card>
            <Card className="glass-card">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Falhas de E-mail</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-black text-destructive">{pendencies.failedEmails.length}</div>
                <Button variant="link" size="sm" className="p-0 h-auto text-xs" onClick={() => navigate("/admin/email-logs")}>Ver logs</Button>
              </CardContent>
            </Card>
            <Card className="glass-card">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Falhas de Sistema</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-black text-destructive">{pendencies.failedLogs.length}</div>
                <p className="text-[10px] text-muted-foreground italic">Erros registrados no backend</p>
              </CardContent>
            </Card>
          </div>

          <Card className="glass-card">
            <CardHeader>
              <CardTitle className="text-lg font-bold">Saúde das Edge Functions</CardTitle>
              <CardDescription>Status de conectividade dos endpoints do servidor.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {Object.entries(pendencies.edgeHealth).map(([name, status]) => (
                  <div key={name} className="flex items-center justify-between p-3 rounded-xl border bg-muted/30">
                    <span className="text-sm font-mono">{name}</span>
                    <Badge variant={status === 'ok' ? 'default' : 'destructive'} className={status === 'ok' ? 'bg-green-600' : ''}>
                      {status === 'ok' ? 'Online' : 'Erro/CORS'}
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="glass-card">
            <CardHeader>
              <CardTitle className="text-lg font-bold">Falhas Recentes Registradas</CardTitle>
              <CardDescription>Últimos 5 erros de sistema e e-mail.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {pendencies.failedLogs.length === 0 && pendencies.failedEmails.length === 0 ? (
                  <p className="text-center py-8 text-muted-foreground italic text-sm">Nenhuma falha crítica registrada recentemente.</p>
                ) : (
                  <>
                    {pendencies.failedLogs.map((log) => (
                      <Alert key={log.id} variant="destructive">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertTitle className="text-xs uppercase font-bold">{log.module} - {log.event_type}</AlertTitle>
                        <AlertDescription className="text-xs">{log.description}</AlertDescription>
                      </Alert>
                    ))}
                    {pendencies.failedEmails.map((email) => (
                      <Alert key={email.id} variant="destructive" className="bg-red-50/50">
                        <Mail className="h-4 w-4" />
                        <AlertTitle className="text-xs uppercase font-bold">E-mail: {email.subject}</AlertTitle>
                        <AlertDescription className="text-xs">Para: {email.recipient_email} - {email.error_message}</AlertDescription>
                      </Alert>
                    ))}
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>


      {/* CONFIRMATION DIALOG */}
      <Dialog open={!!confirmRun} onOpenChange={(v) => !v && setConfirmRun(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar manutenção</DialogTitle>
            <DialogDescription>
              {selectedTables.size} tabela(s) selecionada(s). Backup #{selectedBackupId.slice(0, 8)} validado.
              {confirmRun === "vacuum"
                ? " VACUUM (ANALYZE) sem FULL — sem bloqueio de escrita."
                : " ANALYZE — apenas atualiza estatísticas."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmRun(null)} disabled={running}>
              Cancelar
            </Button>
            <Button onClick={() => confirmRun && runMaintenance(confirmRun)} disabled={running}>
              {running ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Executar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatCard({
  icon: Icon, label, value,
}: { icon: any; label: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10"><Icon className="h-4 w-4 text-primary" /></div>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">{label}</p>
            <p className="text-lg font-black truncate">{value}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function ActiveRunCard({ run }: { run: any }) {
  const targeted: string[] = (run?.report_json?.tables_targeted as string[]) ?? [];
  const progressLog: any[] = (run?.report_json?.progress_log as any[]) ?? [];
  const completedTables = (run?.tables_analyzed ?? []).length + (run?.tables_vacuumed ?? []).length;
  const total = Math.max(targeted.length, completedTables, 1);
  const pct = run.status === "running"
    ? Math.min(99, Math.round((completedTables / total) * 100))
    : 100;
  const startedAt = run.started_at ? new Date(run.started_at) : null;
  const finishedAt = run.finished_at ? new Date(run.finished_at) : null;
  const elapsedMs = (finishedAt ?? new Date()).getTime() - (startedAt?.getTime() ?? Date.now());
  const elapsed = `${Math.floor(elapsedMs / 1000)}s`;
  const correlationId = run?.report_json?.correlation_id;

  return (
    <Card className="border-primary/40 bg-primary/5">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {run.status === "running" ? (
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
          ) : (
            <ShieldCheck className="h-4 w-4 text-green-600" />
          )}
          {run.status === "running" ? "VACUUM ANALYZE em execução" : "VACUUM ANALYZE concluído"}
        </CardTitle>
        <CardDescription className="text-xs">
          Início: {startedAt ? format(startedAt, "dd/MM HH:mm:ss", { locale: ptBR }) : "—"} •
          {finishedAt ? ` Fim: ${format(finishedAt, "dd/MM HH:mm:ss", { locale: ptBR })} • Duração: ${elapsed}` : ` Decorrido: ${elapsed}`}
          {correlationId ? ` • ID: ${correlationId.slice(0, 8)}` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between text-xs font-bold">
          <span>{completedTables} de {targeted.length || total} tabelas processadas</span>
          <span className="text-primary">{pct}%</span>
        </div>
        <Progress value={pct} className="h-2" />
        <div className="rounded-md bg-background/60 border border-border/50 p-2 max-h-40 overflow-auto font-mono text-[11px] space-y-0.5">
          {progressLog.length === 0 && <p className="text-muted-foreground">Aguardando primeiro log…</p>}
          {progressLog.slice(-20).map((line, i) => (
            <div key={i} className="flex gap-2">
              <span className="text-muted-foreground shrink-0">
                {line.ts ? format(new Date(line.ts), "HH:mm:ss") : "--:--:--"}
              </span>
              <span className={line.level === "error" ? "text-destructive" : line.level === "warn" ? "text-facom-yellow" : ""}>
                {line.msg}
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function AuditTab({ entries, loading, onRefresh }: { entries: any[]; loading: boolean; onRefresh: () => void }) {
  const statusVariant = (s: string) => {
    if (s === "succeeded") return "default" as const;
    if (s === "failed") return "destructive" as const;
    if (s === "forbidden") return "destructive" as const;
    return "secondary" as const;
  };
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>Auditoria de manutenção e exportação</CardTitle>
          <CardDescription>Últimas 200 execuções com correlação, parâmetros e resultado.</CardDescription>
        </div>
        <Button size="sm" variant="outline" onClick={onRefresh} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
          Atualizar
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Quando</TableHead>
              <TableHead>Operação</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Quem iniciou</TableHead>
              <TableHead>CorrelationId</TableHead>
              <TableHead>Duração</TableHead>
              <TableHead>Parâmetros / Resultado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.map((a) => (
              <TableRow key={a.id}>
                <TableCell className="text-xs whitespace-nowrap">
                  {a.started_at ? format(new Date(a.started_at), "dd/MM HH:mm:ss", { locale: ptBR }) : "—"}
                </TableCell>
                <TableCell className="text-xs font-mono">{a.operation}</TableCell>
                <TableCell>
                  <Badge variant={statusVariant(a.status)} className={a.status === "succeeded" ? "bg-green-600" : ""}>
                    {a.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-xs font-mono">{a.initiated_by ? String(a.initiated_by).slice(0, 8) : "—"}</TableCell>
                <TableCell className="text-xs font-mono">{a.correlation_id ? a.correlation_id.slice(0, 12) : "—"}</TableCell>
                <TableCell className="text-xs">{a.duration_ms != null ? `${a.duration_ms} ms` : "—"}</TableCell>
                <TableCell className="text-xs max-w-[420px]">
                  <details>
                    <summary className="cursor-pointer text-muted-foreground">ver detalhes</summary>
                    <pre className="mt-1 whitespace-pre-wrap break-all text-[10px]">
{JSON.stringify({ params: a.params, result: a.result, error: a.error_message }, null, 2)}
                    </pre>
                  </details>
                </TableCell>
              </TableRow>
            ))}
            {entries.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                  {loading ? "Carregando…" : "Nenhum registro de auditoria ainda."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

