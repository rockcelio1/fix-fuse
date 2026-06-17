import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Loader2, Save, Send, ArrowLeft, ShieldAlert, Route as RouteIcon, RotateCcw, History } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { appEmailService } from "@/services/appEmailService";

interface RoutingRule {
  id: string;
  context: string;
  function_name: string;
  description: string | null;
  category: string;
  provider_configured: "system_default" | "resend" | "lovable_auth" | "smtp" | "disabled";
  from_email: string | null;
  from_name: string | null;
  enabled: boolean;
  is_auth_related: boolean;
  requires_confirmation_for_change: boolean;
  updated_at: string;
}

const PROVIDER_LABELS: Record<RoutingRule["provider_configured"], string> = {
  system_default: "Padrão do sistema (Resend)",
  resend: "Resend",
  lovable_auth: "Lovable / Auth",
  smtp: "SMTP",
  disabled: "Desativado",
};

const SYSTEM_DEFAULT_PROVIDER = "resend";

function effectiveProvider(rule: RoutingRule): string {
  if (!rule.enabled) return "disabled";
  if (rule.provider_configured === "system_default") return SYSTEM_DEFAULT_PROVIDER;
  return rule.provider_configured;
}

export default function EmailRoutingPage() {
  const navigate = useNavigate();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [rules, setRules] = useState<RoutingRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [filterProvider, setFilterProvider] = useState<string>("all");

  // confirm change for sensitive contexts
  const [pendingChange, setPendingChange] = useState<{ rule: RoutingRule; newProvider: RoutingRule["provider_configured"] } | null>(null);

  // manual test dialog
  const [testTarget, setTestTarget] = useState<RoutingRule | null>(null);
  const [testEmail, setTestEmail] = useState("cpd@facom.com.br");
  const [sendingTest, setSendingTest] = useState(false);

  // reprocess
  const [reprocessing, setReprocessing] = useState<string | null>(null);

  // audit log
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setIsAdmin(false); return; }
      const { data: profile } = await supabase
        .from("profiles")
        .select("role, email")
        .eq("id", user.id)
        .single();
      const ok = profile?.email === "cpd@facom.com.br"
        || ["admin", "administrador", "administrator"].includes((profile?.role || "") as string);
      setIsAdmin(ok);
    })();
    fetchRules();
    fetchAuditLogs();
  }, []);

  const fetchAuditLogs = async () => {
    setAuditLoading(true);
    const { data, error } = await supabase
      .from("email_provider_audit_logs" as any)
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    if (!error) setAuditLogs((data as any) || []);
    setAuditLoading(false);
  };

  const reprocessFailures = async (rule: RoutingRule) => {
    if (!isAdmin) { toast.error("Apenas administradores."); return; }
    setReprocessing(rule.id);
    try {
      const { data, error } = await supabase.rpc(
        "reprocess_email_failures_for_function" as any,
        { p_context: rule.context }
      );
      if (error) throw error;
      const r = (data as any) || {};
      toast.success(
        `Reprocessado: ${r.requeued ?? 0} reenfileirado(s), ${r.skipped_duplicate ?? 0} ignorado(s) por idempotência, ${r.failed ?? 0} falha(s).`
      );
      fetchAuditLogs();
    } catch (e: any) {
      toast.error("Falha ao reprocessar: " + (e?.message ?? e));
    } finally {
      setReprocessing(null);
    }
  };

  const fetchRules = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("email_routing_rules" as any)
      .select("*")
      .order("category", { ascending: true })
      .order("function_name", { ascending: true });
    if (error) {
      toast.error("Erro ao carregar regras de roteamento.");
      console.error(error);
    } else {
      setRules((data as any) || []);
    }
    setLoading(false);
  };

  const categories = useMemo(
    () => Array.from(new Set(rules.map(r => r.category))).sort(),
    [rules]
  );

  const filtered = useMemo(() => {
    return rules.filter(r => {
      if (filterCategory !== "all" && r.category !== filterCategory) return false;
      if (filterProvider !== "all" && effectiveProvider(r) !== filterProvider) return false;
      if (search.trim()) {
        const s = search.toLowerCase();
        if (!r.function_name.toLowerCase().includes(s) && !r.context.toLowerCase().includes(s)) return false;
      }
      return true;
    });
  }, [rules, filterCategory, filterProvider, search]);

  const persistChange = async (rule: RoutingRule, patch: Partial<RoutingRule>) => {
    setSaving(rule.id);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("email_routing_rules" as any)
      .update({ ...patch, updated_by: user?.id ?? null })
      .eq("id", rule.id);
    setSaving(null);
    if (error) {
      toast.error("Falha ao salvar: " + error.message);
      return;
    }
    setRules(prev => prev.map(r => r.id === rule.id ? { ...r, ...patch, updated_at: new Date().toISOString() } as RoutingRule : r));
    toast.success("Regra atualizada.");
  };

  const handleProviderChange = (rule: RoutingRule, newProvider: RoutingRule["provider_configured"]) => {
    if (!isAdmin) { toast.error("Apenas administradores podem alterar."); return; }
    if (rule.requires_confirmation_for_change && newProvider !== rule.provider_configured) {
      setPendingChange({ rule, newProvider });
      return;
    }
    persistChange(rule, { provider_configured: newProvider });
  };

  const confirmPending = async () => {
    if (!pendingChange) return;
    const { rule, newProvider } = pendingChange;
    setPendingChange(null);
    await persistChange(rule, { provider_configured: newProvider });
  };

  const handleToggleEnabled = (rule: RoutingRule, enabled: boolean) => {
    if (!isAdmin) { toast.error("Apenas administradores podem alterar."); return; }
    persistChange(rule, { enabled });
  };

  const openTest = (rule: RoutingRule) => {
    setTestTarget(rule);
    setTestEmail("cpd@facom.com.br");
  };

  const confirmSendTest = async () => {
    if (!testTarget) return;
    if (!isAdmin) { toast.error("Apenas administradores podem testar."); return; }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(testEmail)) { toast.error("E-mail inválido."); return; }
    setSendingTest(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const adminId = user?.id ?? "unknown-admin";
      const ts = Date.now();
      const uniq = (globalThis.crypto?.randomUUID?.() ?? `${ts}-${Math.random().toString(36).slice(2)}`);
      await appEmailService.send({
        to: testEmail,
        subject: `Teste manual roteamento - ${testTarget.function_name} [${uniq.slice(0, 8)}]`,
        templateName: "resend_manual_test",
        idempotencyKey: `email_route_manual_test:${testTarget.context}:${adminId}:${ts}:${uniq}`,
        payload: {
          context: "email_route_manual_test",
          tested_context: testTarget.context,
          function_name: testTarget.function_name,
          provider_effective: effectiveProvider(testTarget),
          provider: "resend",
          triggered_by: "manual_admin_action",
          confirmed_by_admin: true,
          manual_admin_confirmed: "true",
          admin_user_id: adminId,
          requested_at: new Date(ts).toISOString(),
        },
      });
      await supabase.rpc("log_email_provider_audit" as any, {
        p_action_type: "manual_test_sent",
        p_context: testTarget.context,
        p_function_name: testTarget.function_name,
        p_provider_effective: effectiveProvider(testTarget),
        p_status: "success",
        p_error_message: null,
        p_metadata: { recipient: testEmail, idempotency_ts: ts },
      });
      toast.success("Teste enviado.");
      setTestTarget(null);
      fetchAuditLogs();
    } catch (e: any) {
      toast.error("Falha no teste: " + (e?.message ?? e));
      await supabase.rpc("log_email_provider_audit" as any, {
        p_action_type: "manual_test_sent",
        p_context: testTarget.context,
        p_function_name: testTarget.function_name,
        p_provider_effective: effectiveProvider(testTarget),
        p_status: "failed",
        p_error_message: String(e?.message ?? e),
        p_metadata: { recipient: testEmail },
      });
    } finally {
      setSendingTest(false);
    }
  };

  if (isAdmin === false) {
    return (
      <div className="p-8 max-w-3xl mx-auto">
        <Alert variant="destructive">
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle>Acesso restrito</AlertTitle>
          <AlertDescription>Apenas administradores podem acessar o roteamento de e-mail.</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate("/email")}>
            <ArrowLeft className="w-4 h-4 mr-1" /> Voltar
          </Button>
          <h1 className="text-3xl font-black tracking-tighter facom-text-shimmer uppercase flex items-center gap-2">
            <RouteIcon className="w-7 h-7" /> Roteamento por Função
          </h1>
        </div>
        <Badge variant="outline" className="bg-primary/5">
          Provedor padrão do sistema: <strong className="ml-1">Resend</strong>
        </Badge>
      </div>

      <Alert className="bg-primary/5 border-primary/10">
        <AlertTitle className="text-xs uppercase font-bold">Como funciona</AlertTitle>
        <AlertDescription className="text-xs">
          Cada função do sistema pode usar o <strong>Padrão do sistema</strong> (Resend) ou um provedor específico.
          Funções de autenticação devem permanecer em <strong>Lovable / Auth</strong>. Falhas não fazem
          fallback silencioso para outro provedor.
        </AlertDescription>
      </Alert>

      <Card className="glass-card border-primary/10">
        <CardHeader>
          <CardTitle>Filtros</CardTitle>
          <CardDescription>Localize uma função pela categoria, provedor efetivo ou texto livre.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Input
              placeholder="Buscar por função ou contexto"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <Select value={filterCategory} onValueChange={setFilterCategory}>
              <SelectTrigger><SelectValue placeholder="Categoria" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as categorias</SelectItem>
                {categories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filterProvider} onValueChange={setFilterProvider}>
              <SelectTrigger><SelectValue placeholder="Provedor efetivo" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os provedores</SelectItem>
                <SelectItem value="resend">Resend</SelectItem>
                <SelectItem value="lovable_auth">Lovable / Auth</SelectItem>
                <SelectItem value="smtp">SMTP</SelectItem>
                <SelectItem value="disabled">Desativado</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card className="glass-card border-primary/10">
        <CardHeader>
          <CardTitle>Funções de envio</CardTitle>
          <CardDescription>{filtered.length} função(ões) encontrada(s).</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin mr-2" /> Carregando...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Função</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Provedor configurado</TableHead>
                    <TableHead>Provedor efetivo</TableHead>
                    <TableHead>Ativo</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map(rule => {
                    const eff = effectiveProvider(rule);
                    return (
                      <TableRow key={rule.id}>
                        <TableCell className="align-top">
                          <div className="font-bold">{rule.function_name}</div>
                          <div className="text-[11px] text-muted-foreground font-mono">{rule.context}</div>
                          {rule.description && (
                            <div className="text-[11px] text-muted-foreground mt-1">{rule.description}</div>
                          )}
                          {rule.is_auth_related && (
                            <Badge variant="outline" className="mt-1 bg-amber-500/10 text-amber-700 border-amber-300 text-[10px]">
                              Autenticação — manter como Lovable
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="align-top">{rule.category}</TableCell>
                        <TableCell className="align-top w-[220px]">
                          <Select
                            value={rule.provider_configured}
                            onValueChange={(v) => handleProviderChange(rule, v as RoutingRule["provider_configured"])}
                            disabled={!isAdmin || saving === rule.id}
                          >
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="system_default">{PROVIDER_LABELS.system_default}</SelectItem>
                              <SelectItem value="resend">{PROVIDER_LABELS.resend}</SelectItem>
                              <SelectItem value="lovable_auth">{PROVIDER_LABELS.lovable_auth}</SelectItem>
                              <SelectItem value="disabled">{PROVIDER_LABELS.disabled}</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="align-top">
                          <Badge
                            variant="outline"
                            className={
                              eff === "resend" ? "bg-green-500/10 text-green-700 border-green-300"
                              : eff === "lovable_auth" ? "bg-blue-500/10 text-blue-700 border-blue-300"
                              : eff === "disabled" ? "bg-muted text-muted-foreground"
                              : "bg-muted"
                            }
                          >
                            {eff}
                          </Badge>
                        </TableCell>
                        <TableCell className="align-top">
                          <Switch
                            checked={rule.enabled}
                            onCheckedChange={(v) => handleToggleEnabled(rule, v)}
                            disabled={!isAdmin || saving === rule.id}
                          />
                        </TableCell>
                        <TableCell className="align-top text-right">
                          <div className="flex flex-col gap-1 items-end">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openTest(rule)}
                              disabled={!isAdmin || !rule.enabled || rule.is_auth_related}
                              title={rule.is_auth_related ? "Teste manual indisponível para autenticação" : "Enviar teste manual"}
                            >
                              <Send className="w-3 h-3 mr-1" /> Testar
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => reprocessFailures(rule)}
                              disabled={!isAdmin || reprocessing === rule.id || rule.is_auth_related}
                              title="Reprocessar falhas recentes desta função (idempotente)"
                            >
                              {reprocessing === rule.id
                                ? <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                : <RotateCcw className="w-3 h-3 mr-1" />}
                              Reprocessar falhas
                            </Button>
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

      <Card className="glass-card border-primary/10">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><History className="w-4 h-4" /> Auditoria de provedor de e-mail</CardTitle>
          <CardDescription>
            Últimas 50 ações: alterações de provedor, testes manuais e reprocessamento.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {auditLoading ? (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin mr-2" /> Carregando...
            </div>
          ) : auditLogs.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum registro ainda.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Quando</TableHead>
                    <TableHead>Ação</TableHead>
                    <TableHead>Função / Contexto</TableHead>
                    <TableHead>Provedor</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Por</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auditLogs.map((l: any) => (
                    <TableRow key={l.id}>
                      <TableCell className="text-xs whitespace-nowrap">
                        {new Date(l.created_at).toLocaleString("pt-BR")}
                      </TableCell>
                      <TableCell className="text-xs font-mono">{l.action_type}</TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">{l.function_name || "—"}</div>
                        <div className="text-muted-foreground font-mono text-[10px]">{l.context || ""}</div>
                      </TableCell>
                      <TableCell className="text-xs">
                        {l.old_provider && l.new_provider
                          ? <span><span className="line-through opacity-60">{l.old_provider}</span> → <strong>{l.new_provider}</strong></span>
                          : (l.provider_effective || "—")}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge variant="outline" className={
                          l.status === "success" ? "bg-green-500/10 text-green-700 border-green-300"
                          : "bg-destructive/10 text-destructive border-destructive/30"
                        }>{l.status}</Badge>
                        {l.error_message && (
                          <div className="text-[10px] text-destructive mt-1">{l.error_message}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">{l.actor_email || "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Confirm change dialog */}
      <AlertDialog open={!!pendingChange} onOpenChange={(o) => !o && setPendingChange(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar alteração de provedor</AlertDialogTitle>
            <AlertDialogDescription>
              Esta função é sensível e exige confirmação. Alterar
              <strong> {pendingChange?.rule.function_name} </strong>
              para <strong>{pendingChange ? PROVIDER_LABELS[pendingChange.newProvider] : ""}</strong>?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmPending}>
              <Save className="w-4 h-4 mr-1" /> Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Manual test dialog */}
      <AlertDialog open={!!testTarget} onOpenChange={(o) => !o && !sendingTest && setTestTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Teste manual de roteamento</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p><strong>Função:</strong> {testTarget?.function_name}</p>
                <p><strong>Contexto:</strong> <span className="font-mono">{testTarget?.context}</span></p>
                <p><strong>Provedor efetivo:</strong> {testTarget && effectiveProvider(testTarget)}</p>
                <div className="pt-2">
                  <Label htmlFor="route-test-email">Destinatário</Label>
                  <Input
                    id="route-test-email"
                    type="email"
                    value={testEmail}
                    onChange={e => setTestEmail(e.target.value)}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  O log será registrado como <span className="font-mono">email_route_manual_test</span>, sem afetar e-mails reais.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={sendingTest}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); confirmSendTest(); }} disabled={sendingTest}>
              {sendingTest ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Send className="w-4 h-4 mr-1" />}
              Confirmar e enviar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
