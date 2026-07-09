/**
 * Configurações > OneDrive / Armazenamento (admin)
 *
 * Tela completa de administração do armazenamento OneDrive:
 *  - Aba Conexão: status, conta vinculada, modo de fallback.
 *  - Aba Roteamento: 3 templates de pasta (chamado, print, comentário) com
 *    placeholders {ano}, {mes}, {numero_chamado}, {ticket_id},
 *    {comentario_id}, {user_id}.
 *  - Aba Fila de retry: lista a fila `onedrive_upload_queue`, permite
 *    forçar retry imediato de um item e mostra erros.
 *  - Aba Logs: busca textual, filtros por ação/status/provedor/data,
 *    paginação e exportação CSV dos resultados.
 *  - Botão "Reenviar anexos com falha" no topo da aba Fila.
 */

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Cloud, AlertTriangle, ShieldCheck, Loader2, ArrowLeft, Info, RefreshCw, Download, Search, Play } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { invalidateStorageRouteCache } from "@/services/fileStorageService";
import { NewBadge } from "@/components/ui/new-badge";
import { escapeCsvCell } from "@/lib/security/sanitize";

interface FeatureRoute {
  id: string;
  feature_key: string;
  feature_label: string;
  provider: "inherit" | "system_default" | "onedrive" | "disabled";
  folder_template: string | null;
  enabled: boolean;
}
interface IntegrationSettings {
  id: string;
  status: string;
  account_label: string | null;
  tenant_label: string | null;
  root_folder_path: string | null;
  fallback_mode: "disabled" | "system_default";
  last_verified_at: string | null;
  last_error: string | null;
}
interface AuditRow {
  id: string;
  created_at: string;
  event_type: string;
  provider: string | null;
  message: string | null;
  error_code: string | null;
  folder_path: string | null;
}
interface QueueRow {
  id: string;
  attachment_id: string | null;
  ticket_id: string | null;
  file_name: string;
  feature_key: string;
  target_path: string | null;
  status: "pending" | "processing" | "success" | "failed_permanent";
  attempts: number;
  max_attempts: number;
  last_error: string | null;
  next_attempt_at: string;
  created_at: string;
}

const FLAG_ON = (import.meta as any).env?.VITE_ENABLE_ONEDRIVE_STORAGE === "true";
const PAGE_SIZE = 50;

const ACTIONS = [
  { value: "all", label: "Todas as ações" },
  { value: "onedrive_upload_ok", label: "Upload OK" },
  { value: "onedrive_upload_failed", label: "Upload falhou" },
  { value: "onedrive_download", label: "Download" },
  { value: "onedrive_queue_enqueued", label: "Enfileirado" },
  { value: "onedrive_retry_success", label: "Retry OK" },
  { value: "onedrive_retry_failed", label: "Retry falhou" },
  { value: "onedrive_retry_failed_permanent", label: "Retry permanente" },
  { value: "onedrive_requeue", label: "Reenfileirado pelo admin" },
];
const STATUS_PRESETS = [
  { value: "all", label: "Todos" },
  { value: "success", label: "Sucesso" },
  { value: "failure", label: "Falha" },
];
const PROVIDERS = [
  { value: "all", label: "Todos" },
  { value: "onedrive", label: "OneDrive" },
  { value: "system_default", label: "Sistema (bucket)" },
];

export default function StorageOneDrivePage() {
  const navigate = useNavigate();
  const { role, loading: userLoading } = useCurrentUser();
  const isAdmin = role === "administrador";

  const [settings, setSettings] = useState<IntegrationSettings | null>(null);
  const [routes, setRoutes] = useState<FeatureRoute[]>([]);
  const [queue, setQueue] = useState<QueueRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [requeueOpen, setRequeueOpen] = useState(false);
  const [requeueBusy, setRequeueBusy] = useState(false);

  // Filtros de logs
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logsPage, setLogsPage] = useState(0);
  const [fAction, setFAction] = useState("all");
  const [fStatus, setFStatus] = useState("all");
  const [fProvider, setFProvider] = useState("all");
  const [fRange, setFRange] = useState("7d");
  const [fSearch, setFSearch] = useState("");

  useEffect(() => {
    if (userLoading) return;
    if (!isAdmin) return;
    void loadAll();
    void loadQueue();
  }, [userLoading, isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    void loadLogs();
  }, [isAdmin, fAction, fStatus, fProvider, fRange, logsPage]);

  async function loadAll() {
    setLoading(true);
    try {
      const [settingsRes, routesRes] = await Promise.all([
        supabase.from("storage_integration_settings").select("*").maybeSingle(),
        supabase.from("storage_feature_routes").select("*").order("feature_label"),
      ]);
      setSettings((settingsRes.data as IntegrationSettings | null) ?? null);
      setRoutes((routesRes.data as FeatureRoute[]) ?? []);
    } catch (err) {
      console.error("[storage-onedrive] load failed", err);
      toast.error("Não foi possível carregar as configurações.");
    } finally {
      setLoading(false);
    }
  }

  async function loadQueue() {
    const { data } = await supabase
      .from("onedrive_upload_queue" as any)
      .select("id, attachment_id, ticket_id, file_name, feature_key, target_path, status, attempts, max_attempts, last_error, next_attempt_at, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    setQueue((data as any) ?? []);
  }

  async function loadLogs() {
    setLogsLoading(true);
    try {
      const since = (() => {
        const d = new Date();
        if (fRange === "24h") d.setHours(d.getHours() - 24);
        else if (fRange === "7d") d.setDate(d.getDate() - 7);
        else if (fRange === "30d") d.setDate(d.getDate() - 30);
        else d.setFullYear(d.getFullYear() - 1);
        return d.toISOString();
      })();

      let q = supabase
        .from("storage_audit_logs")
        .select("id, created_at, event_type, provider, message, error_code, folder_path", { count: "exact" })
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .range(logsPage * PAGE_SIZE, logsPage * PAGE_SIZE + PAGE_SIZE - 1);

      if (fAction !== "all") q = q.eq("event_type", fAction);
      if (fProvider !== "all") q = q.eq("provider", fProvider);
      if (fStatus === "success") q = q.is("error_code", null);
      if (fStatus === "failure") q = q.not("error_code", "is", null);
      if (fSearch.trim()) {
        const s = `%${fSearch.trim()}%`;
        q = q.or(`message.ilike.${s},folder_path.ilike.${s},event_type.ilike.${s}`);
      }

      const { data, count } = await q;
      setAudit((data as AuditRow[]) ?? []);
      setLogsTotal(count ?? 0);
    } finally {
      setLogsLoading(false);
    }
  }

  async function ensureSettingsRow() {
    if (settings) return settings;
    const { data } = await supabase
      .from("storage_integration_settings")
      .insert({ provider: "onedrive", status: "disconnected", fallback_mode: "system_default" })
      .select("*").single();
    setSettings(data as IntegrationSettings);
    return data as IntegrationSettings;
  }

  async function updateFallback(mode: "disabled" | "system_default") {
    const row = await ensureSettingsRow();
    if (!row) return;
    const { error } = await supabase.from("storage_integration_settings").update({ fallback_mode: mode }).eq("id", row.id);
    if (error) return toast.error("Falha ao salvar fallback.");
    setSettings({ ...row, fallback_mode: mode });
    toast.success("Fallback atualizado.");
  }

  async function updateRoute(route: FeatureRoute, patch: Partial<FeatureRoute>) {
    setSavingId(route.id);
    const next = { ...route, ...patch };
    const { error } = await supabase.from("storage_feature_routes").update({
      provider: next.provider,
      folder_template: next.folder_template,
      enabled: next.enabled,
    }).eq("id", route.id);
    setSavingId(null);
    if (error) return toast.error("Falha ao salvar roteamento.");
    setRoutes((prev) => prev.map((r) => (r.id === route.id ? next : r)));
    invalidateStorageRouteCache();
    toast.success(`"${route.feature_label}" salvo.`);
  }

  async function runRequeue() {
    setRequeueBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("onedrive-requeue-failed", {
        body: { window_days: 30 },
      });
      if (error) throw error;
      const r = data as any;
      toast.success(`Reenfileirados: ${r?.enqueued ?? 0} • Ignorados (já na fila): ${r?.skipped ?? 0} • Reativados: ${r?.requeued_failed_permanent ?? 0}`);
      void loadQueue();
      void loadLogs();
    } catch (err: any) {
      toast.error(`Falha ao reenfileirar: ${err?.message ?? "erro"}`);
    } finally {
      setRequeueBusy(false);
      setRequeueOpen(false);
    }
  }

  async function retryOne(id: string) {
    const t = toast.loading("Tentando reenviar...");
    const { data, error } = await supabase.functions.invoke("onedrive-retry-worker", { body: { item_id: id } });
    toast.dismiss(t);
    if (error) toast.error(error.message);
    else toast.success(`Processado: ${JSON.stringify((data as any)?.results?.[0]?.status ?? data)}`);
    void loadQueue();
  }

  function exportCsv() {
    const rows = [
      ["created_at", "event_type", "provider", "error_code", "folder_path", "message"],
      ...audit.map((a) => [
        a.created_at, a.event_type, a.provider ?? "", a.error_code ?? "",
        a.folder_path ?? "", (a.message ?? "").replace(/[\r\n]+/g, " "),
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => escapeCsvCell(c)).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `storage-logs-${Date.now()}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  const statusBadge = useMemo(() => {
    if (!FLAG_ON) {
      return <Badge variant="secondary" className="gap-1"><Info className="h-3 w-3" /> Desativada por flag</Badge>;
    }
    const s = settings?.status ?? "disconnected";
    return s === "connected"
      ? <Badge className="gap-1 bg-emerald-600 hover:bg-emerald-600"><ShieldCheck className="h-3 w-3" /> Conectado</Badge>
      : <Badge variant="outline" className="gap-1"><AlertTriangle className="h-3 w-3" /> Não conectado</Badge>;
  }, [settings]);

  if (userLoading) {
    return <div className="flex h-64 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }
  if (!isAdmin) {
    return (
      <Card className="max-w-2xl"><CardHeader>
        <CardTitle>Acesso restrito</CardTitle>
        <CardDescription>Apenas administradores podem acessar esta área.</CardDescription>
      </CardHeader></Card>
    );
  }

  const totalPages = Math.max(1, Math.ceil(logsTotal / PAGE_SIZE));

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate("/configuracoes")}>
          <ArrowLeft className="mr-1 h-4 w-4" /> Voltar
        </Button>
        <div className="flex items-center gap-2">
          <Cloud className="h-5 w-5 text-primary" />
          <h1 className="text-2xl font-semibold">OneDrive / Armazenamento</h1>
          <NewBadge featureKey="admin_storage_onedrive_page" autoSeenOnMount />
        </div>
        <div className="ml-auto">{statusBadge}</div>
      </div>

      {!FLAG_ON && (
        <Card className="border-amber-200/60 bg-amber-50 dark:bg-amber-950/30">
          <CardContent className="flex items-start gap-3 p-4 text-sm">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              A integração com OneDrive está <strong>desativada por feature flag</strong>{" "}
              (<code>VITE_ENABLE_ONEDRIVE_STORAGE</code>). Você pode configurar tudo
              nesta tela, mas nada será enviado ao OneDrive até a flag ser ligada.
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="conexao" className="w-full">
        <TabsList>
          <TabsTrigger value="conexao">Conexão</TabsTrigger>
          <TabsTrigger value="roteamento">
            Roteamento <NewBadge featureKey="admin_storage_onedrive_templates" />
          </TabsTrigger>
          <TabsTrigger value="fila">
            Fila de retry <NewBadge featureKey="admin_storage_onedrive_retry_queue" />
          </TabsTrigger>
          <TabsTrigger value="logs">
            Logs <NewBadge featureKey="admin_storage_onedrive_audit_filters" />
          </TabsTrigger>
        </TabsList>

        {/* CONEXÃO */}
        <TabsContent value="conexao" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Conexão OneDrive</CardTitle>
              <CardDescription>Gerenciada pelo conector da Lovable. Tokens nunca chegam ao navegador.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                <div><Label>Status</Label><div className="mt-1">{statusBadge}</div></div>
                <div><Label>Conta vinculada</Label><Input readOnly value={settings?.account_label ?? "—"} className="mt-1 bg-muted" /></div>
                <div><Label>Tenant</Label><Input readOnly value={settings?.tenant_label ?? "—"} className="mt-1 bg-muted" /></div>
                <div><Label>Pasta raiz</Label><Input readOnly value={settings?.root_folder_path ?? "—"} className="mt-1 bg-muted" /></div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <Button onClick={async () => {
                  const t = toast.loading("Verificando conexão...");
                  const { data, error } = await supabase.functions.invoke("onedrive-verify", { body: {} });
                  toast.dismiss(t);
                  if (error || (data as any)?.error) toast.error(`Falha: ${(data as any)?.error ?? error?.message}`);
                  else toast.success(`Conectado: ${(data as any)?.account_label ?? "OneDrive"}`);
                  void loadAll();
                }}>Verificar conexão</Button>
                <Button variant="ghost" onClick={() => void loadAll()} disabled={loading}>
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Atualizar
                </Button>
              </div>

              <div className="rounded-md border p-3">
                <Label>Fallback ao falhar OneDrive</Label>
                <div className="mt-2 flex items-center gap-3">
                  <Select value={settings?.fallback_mode ?? "system_default"} onValueChange={(v) => void updateFallback(v as any)}>
                    <SelectTrigger className="w-72"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="system_default">Cair para storage padrão do sistema</SelectItem>
                      <SelectItem value="disabled">Desativado (mostrar erro ao usuário)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ROTEAMENTO */}
        <TabsContent value="roteamento" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Templates de pasta por tipo de anexo</CardTitle>
              <CardDescription>
                Placeholders suportados: <code>{"{ano}"}</code>, <code>{"{mes}"}</code>,{" "}
                <code>{"{numero_chamado}"}</code>, <code>{"{ticket_id}"}</code>,{" "}
                <code>{"{comentario_id}"}</code>, <code>{"{user_id}"}</code>.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Funcionalidade</TableHead>
                  <TableHead className="w-48">Provider</TableHead>
                  <TableHead>Pasta (template)</TableHead>
                  <TableHead className="w-24">Ativa</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {routes.length === 0 && !loading && (
                    <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">Nenhuma rota cadastrada.</TableCell></TableRow>
                  )}
                  {routes.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">
                        {r.feature_label}
                        <div className="text-xs text-muted-foreground">{r.feature_key}</div>
                      </TableCell>
                      <TableCell>
                        <Select value={r.provider} onValueChange={(v) => void updateRoute(r, { provider: v as FeatureRoute["provider"] })} disabled={savingId === r.id}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="inherit">Herda padrão</SelectItem>
                            <SelectItem value="system_default">Storage do sistema</SelectItem>
                            <SelectItem value="onedrive">OneDrive</SelectItem>
                            <SelectItem value="disabled">Desativado</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Input
                          defaultValue={r.folder_template ?? ""}
                          placeholder="Chamados/{ano}/{numero_chamado}/Abertura"
                          onBlur={(e) => {
                            const v = e.target.value.trim();
                            if (v !== (r.folder_template ?? "")) void updateRoute(r, { folder_template: v || null });
                          }}
                        />
                      </TableCell>
                      <TableCell>
                        <input
                          type="checkbox"
                          checked={r.enabled}
                          onChange={(e) => void updateRoute(r, { enabled: e.target.checked })}
                          className="h-4 w-4"
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* FILA DE RETRY */}
        <TabsContent value="fila" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle>Fila de retry do OneDrive</CardTitle>
                <CardDescription>
                  Anexos que falharam temporariamente e estão sendo reenviados em segundo plano.
                  O fallback para o bucket permanece intacto até o retry concluir.
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => void loadQueue()}>
                  <RefreshCw className="mr-1 h-4 w-4" /> Atualizar
                </Button>
                <Button onClick={() => setRequeueOpen(true)}>
                  Reenviar anexos com falha
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Arquivo</TableHead>
                  <TableHead className="w-36">Feature</TableHead>
                  <TableHead className="w-32">Status</TableHead>
                  <TableHead className="w-24">Tentativas</TableHead>
                  <TableHead className="w-40">Próx. tentativa</TableHead>
                  <TableHead>Erro</TableHead>
                  <TableHead className="w-24">Ações</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {queue.length === 0 && (
                    <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">Nenhum item na fila.</TableCell></TableRow>
                  )}
                  {queue.map((q) => (
                    <TableRow key={q.id}>
                      <TableCell className="text-sm">{q.file_name}<div className="text-xs text-muted-foreground truncate max-w-xs">{q.target_path}</div></TableCell>
                      <TableCell className="text-xs">{q.feature_key}</TableCell>
                      <TableCell>
                        <Badge variant={q.status === "success" ? "default" : q.status === "failed_permanent" ? "destructive" : "outline"}>
                          {q.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">{q.attempts}/{q.max_attempts}</TableCell>
                      <TableCell className="text-xs">{new Date(q.next_attempt_at).toLocaleString("pt-BR")}</TableCell>
                      <TableCell className="text-xs text-destructive max-w-md truncate">{q.last_error ?? "—"}</TableCell>
                      <TableCell>
                        {(q.status === "pending" || q.status === "failed_permanent") && (
                          <Button size="sm" variant="ghost" onClick={() => void retryOne(q.id)} title="Tentar agora">
                            <Play className="h-4 w-4" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* LOGS */}
        <TabsContent value="logs" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Logs de armazenamento</CardTitle>
              <CardDescription>Busque e filtre uploads, downloads e reenvios.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-2 md:grid-cols-[1fr_180px_160px_180px_140px_auto]">
                <div className="relative">
                  <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    className="pl-8"
                    placeholder="Buscar em mensagem, pasta, evento..."
                    value={fSearch}
                    onChange={(e) => setFSearch(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { setLogsPage(0); void loadLogs(); } }}
                  />
                </div>
                <Select value={fAction} onValueChange={(v) => { setLogsPage(0); setFAction(v); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{ACTIONS.map((a) => <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={fStatus} onValueChange={(v) => { setLogsPage(0); setFStatus(v); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{STATUS_PRESETS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={fProvider} onValueChange={(v) => { setLogsPage(0); setFProvider(v); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{PROVIDERS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={fRange} onValueChange={(v) => { setLogsPage(0); setFRange(v); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="24h">Últimas 24h</SelectItem>
                    <SelectItem value="7d">7 dias</SelectItem>
                    <SelectItem value="30d">30 dias</SelectItem>
                    <SelectItem value="1y">1 ano</SelectItem>
                  </SelectContent>
                </Select>
                <Button variant="outline" onClick={exportCsv} disabled={audit.length === 0}>
                  <Download className="mr-1 h-4 w-4" /> CSV
                </Button>
              </div>

              <div className="text-xs text-muted-foreground">
                {logsLoading ? "Carregando..." : `${logsTotal} eventos • página ${logsPage + 1} de ${totalPages}`}
              </div>

              <Table>
                <TableHeader><TableRow>
                  <TableHead className="w-44">Quando</TableHead>
                  <TableHead className="w-52">Evento</TableHead>
                  <TableHead className="w-32">Provider</TableHead>
                  <TableHead>Pasta / Mensagem</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {audit.length === 0 && !logsLoading && (
                    <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">Nenhum evento.</TableCell></TableRow>
                  )}
                  {audit.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="text-xs">{new Date(a.created_at).toLocaleString("pt-BR")}</TableCell>
                      <TableCell className="text-xs font-mono">{a.event_type}</TableCell>
                      <TableCell className="text-xs">{a.provider ?? "—"}</TableCell>
                      <TableCell className="text-xs">
                        {a.folder_path && <div className="text-muted-foreground truncate max-w-md">{a.folder_path}</div>}
                        {a.error_code && <span className="text-destructive">[{a.error_code}] </span>}
                        {a.message ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" size="sm" disabled={logsPage === 0} onClick={() => setLogsPage(logsPage - 1)}>Anterior</Button>
                <Button variant="outline" size="sm" disabled={logsPage + 1 >= totalPages} onClick={() => setLogsPage(logsPage + 1)}>Próxima</Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <AlertDialog open={requeueOpen} onOpenChange={setRequeueOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reenviar anexos com falha?</AlertDialogTitle>
            <AlertDialogDescription>
              Vou procurar anexos dos últimos 30 dias que ficaram no bucket de fallback ou
              em falha permanente e reagendá-los para nova tentativa no OneDrive.
              Anexos que já subiram com sucesso não são afetados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={requeueBusy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void runRequeue(); }} disabled={requeueBusy}>
              {requeueBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Reenviar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
