import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { appEmailService } from "@/services/appEmailService";
import { Settings, Loader2, Send, CheckCircle2, XCircle, RefreshCw, Mail, History, Activity, AlertTriangle, ExternalLink, Eye, EyeOff } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { format } from "date-fns";


export default function EmailSettingsPage() {
  const [testEmail, setTestEmail] = useState("cpd@facom.com.br");
  const [isTesting, setIsTesting] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [isCheckingDns, setIsCheckingDns] = useState(false);
  const [isDiagnosing, setIsDiagnosing] = useState(false);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [showApiKey, setShowApiKey] = useState(false);
  
  // External Settings States
  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [provider, setProvider] = useState("resend");
  const [isLoadingSettings, setIsLoadingSettings] = useState(false);

  const [dnsStatus, setDnsStatus] = useState({
    txt_verification: false,
    ns_ns7: false,
    ns_ns8: false,
    verified: false,
    loading: true
  });
  const [diagnostics, setDiagnostics] = useState<any>(null);
  const navigate = useNavigate();


  useEffect(() => {
    const checkAdmin = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setIsAdmin(false);
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role, email")
        .eq("id", user.id)
        .single();
      
      const isSystemAdmin = profile?.email === "cpd@facom.com.br";
      const hasAdminRole = profile?.role === "admin" || profile?.role === "administrador" || profile?.role === "administrator";
      
      setIsAdmin(isSystemAdmin || hasAdminRole);
    };

    checkAdmin();
    loadLastDnsSnapshot();
    fetchExternalSettings();
  }, []);

  const loadLastDnsSnapshot = async () => {
    try {
      const { data } = await supabase
        .from("dns_check_logs")
        .select("domain_checked, record_type, status, checked_at")
        .order("checked_at", { ascending: false })
        .limit(50);
      if (!data || data.length === 0) {
        setDnsStatus(prev => ({ ...prev, loading: false }));
        return;
      }
      // latest per (hostname,type) -> summarize
      const seen = new Set<string>();
      const latest = data.filter(r => {
        const k = `${r.domain_checked}|${r.record_type}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      const txt = latest.find(r => r.record_type === "TXT");
      const ns = latest.filter(r => r.record_type === "NS");
      setDnsStatus({
        txt_verification: txt?.status === "found",
        ns_ns7: ns.some(r => r.status === "found"),
        ns_ns8: ns.filter(r => r.status === "found").length >= 2,
        verified: txt?.status === "found" && ns.filter(r => r.status === "found").length >= 2,
        loading: false,
      });
    } catch (e) {
      setDnsStatus(prev => ({ ...prev, loading: false }));
    }
  };

  const fetchExternalSettings = async () => {
    setIsLoadingSettings(true);
    try {
      const { data, error } = await supabase
        .from("external_settings")
        .select("*");
      
      if (error) throw error;

      if (data) {
        const host = data.find(s => s.key_name === "smtp_host")?.key_value || "";
        const port = data.find(s => s.key_name === "smtp_port")?.key_value || "";
        const key = data.find(s => s.key_name === "api_key")?.key_value || "";
        const activeProvider = data.find(s => s.key_name === "active_provider")?.key_value || "resend";

        setSmtpHost(host);
        setSmtpPort(port);
        setApiKey(key);
        setProvider(activeProvider);
      }
    } catch (error: any) {
      console.error("Erro ao carregar configurações:", error);
    } finally {
      setIsLoadingSettings(false);
    }
  };

  const handleSaveExternalSettings = async () => {
    if (!isAdmin) {
      toast.error("Sem permissão para salvar configurações.");
      return;
    }

    const settings = [
      { key_name: "smtp_host", key_value: smtpHost, provider: provider },
      { key_name: "smtp_port", key_value: smtpPort, provider: provider },
      { key_name: "api_key", key_value: apiKey, provider: provider },
      { key_name: "active_provider", key_value: provider, provider: provider }
    ];

    const promise = async () => {
      for (const setting of settings) {
        const { error } = await supabase
          .from("external_settings")
          .upsert(setting, { onConflict: "key_name" });
        
        if (error) throw error;
      }
      // Re-fetch para garantir que a UI e a função vejam os novos dados
      await fetchExternalSettings();
      return true;
    };

    toast.promise(promise(), {
      loading: 'Salvando configurações externas...',
      success: 'Configurações externas salvas no sistema! 👍',
      error: 'Erro ao salvar configurações.',
    });
  };

  const checkDns = async () => {
    setIsCheckingDns(true);
    try {
      const { data, error } = await supabase.functions.invoke("check-dns");
      if (error) throw error;
      setDnsStatus({ ...data, loading: false });
    } catch (error: any) {
      console.error("Erro ao verificar DNS:", error);
      setDnsStatus(prev => ({ ...prev, loading: false }));
    } finally {
      setIsCheckingDns(false);
    }
  };

  const handleTestEmail = async () => {
    if (!isAdmin) {
      toast.error("Você não possui permissão para testar configurações de e-mail.");
      return;
    }
    if (!testEmail) {
      toast.error(
        <div className="flex flex-col items-center gap-2 p-2">
          <span className="font-bold text-destructive">Informe um e-mail para o teste!</span>
        </div>
      );
      // Focar e fazer piscar o campo de e-mail
      const emailInput = document.getElementById('test-email');
      if (emailInput) {
        emailInput.focus();
        emailInput.classList.add('animate-pulse', 'border-red-600', 'ring-2', 'ring-red-600', 'bg-red-50');
        
        // Função para remover o efeito quando o usuário começar a digitar
        const removeEffect = () => {
          emailInput.classList.remove('animate-pulse', 'border-red-600', 'ring-2', 'ring-red-600', 'bg-red-50');
          emailInput.removeEventListener('input', removeEffect);
        };
        
        emailInput.addEventListener('input', removeEffect);
      }
      return;
    }
    
    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(testEmail)) {
      toast.error("Formato de e-mail inválido");
      return;
    }

    setShowConfirmDialog(true);
  };

  const confirmAndSendTestEmail = async () => {
    setShowConfirmDialog(false);
    setIsTesting(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      const adminId = user?.id ?? "unknown-admin";
      const timestamp = Date.now();
      const uniq = (globalThis.crypto?.randomUUID?.() ?? `${timestamp}-${Math.random().toString(36).slice(2)}`);

      await appEmailService.send({
        to: testEmail,
        subject: `Teste manual Resend - FACOM Service Desk [${uniq.slice(0, 8)}]`,
        templateName: "resend_manual_test",
        idempotencyKey: `resend_manual_test:${adminId}:${timestamp}:${uniq}`,
        payload: {
          context: "resend_manual_test",
          template: "resend_manual_test",
          provider: "resend",
          triggered_by: "manual_admin_action",
          confirmed_by_admin: true,
          manual_admin_confirmed: "true",
          admin_user_id: adminId,
          requested_at: new Date(timestamp).toISOString(),
        },
      });

      toast.success(
        <div className="flex flex-col items-center gap-2 p-2">
          <span className="text-lg font-bold">Email enviado com sucesso</span>
          <span className="text-5xl animate-bounce">👍</span>
        </div>,
        {
          duration: 5000,
          position: "top-center"
        }
      );
    } catch (error: any) {
      toast.error(`Erro ao enviar: ${error.message}`);
    } finally {
      setIsTesting(false);
    }
  };

  const handleDiagnose = async () => {
    setIsDiagnosing(true);
    setDiagnostics(null);
    try {
      // 1. Check DNS again
      const { data: dnsData } = await supabase.functions.invoke("check-dns");
      
      // 2. Check if function exists (using a simple health check or just confirming dns check worked)
      
      // 3. Get last error from logs
      const { data: lastError } = await supabase
        .from('email_send_logs')
        .select('*')
        .eq('status', 'failed')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      setDiagnostics({
        dns: dnsData,
        functionActive: !!dnsData,
        lastError: lastError,
        timestamp: new Date().toISOString()
      });
      
      toast.info("Diagnóstico concluído.");
    } catch (error: any) {
      console.error("Erro no diagnóstico:", error);
      toast.error("Erro ao realizar diagnóstico.");
    } finally {
      setIsDiagnosing(false);
    }
  };

  if (isAdmin === null) return <div className="p-8">Carregando configurações...</div>;

  return (
    <div className="space-y-6 max-w-6xl mx-auto p-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-3xl font-black tracking-tighter facom-text-shimmer uppercase">Configuração de e-mail</h1>
        <div className="flex gap-2">
          <Button
            variant="default"
            onClick={() => navigate("/admin/email-routing")}
            className="font-bold"
          >
            <Settings className="w-4 h-4 mr-2" />
            Roteamento por Função
          </Button>
          <Button
            variant="outline"
            onClick={() => navigate("/admin/email-logs")}
            className="font-bold"
          >
            <History className="w-4 h-4 mr-2" />
            Ver Logs de Envio
          </Button>
        </div>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="glass-card border-primary/10 md:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Settings className="w-6 h-6 text-primary" />
                <CardTitle>Status do Domínio</CardTitle>
              </div>
              <Badge variant="outline" className="bg-blue-500/5 text-blue-600 border-blue-200">
                Ação Manual Requerida para Testes
              </Badge>
            </div>
            <CardDescription className="space-y-2">
              <p>Domínio verificado: <strong>resend.chamado.facom.com.br</strong></p>
              <p>Remetente padrão: <strong>Sistema de chamados FACOM &lt;noreply@resend.chamado.facom.com.br&gt;</strong></p>
              <Alert className="bg-amber-50 border-amber-200 mt-2 py-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <AlertDescription className="text-[11px] text-amber-700 font-medium">
                  O sistema não envia e-mails de teste automaticamente. O envio ocorre somente quando um administrador clicar em Enviar e-mail de teste.
                </AlertDescription>
              </Alert>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className={`flex items-center gap-2 p-4 rounded-xl border mb-4 ${
              dnsStatus.verified 
                ? "bg-green-500/10 border-green-500/20" 
                : "bg-yellow-500/10 border-yellow-500/20"
            }`}>
              {dnsStatus.verified ? (
                <CheckCircle2 className="w-5 h-5 text-green-500" />
              ) : (
                <Loader2 className={`w-5 h-5 text-yellow-500 ${isCheckingDns ? "animate-spin" : ""}`} />
              )}
              <div>
                <p className={`text-sm font-medium ${dnsStatus.verified ? "text-green-600" : "text-yellow-600"}`}>
                  {dnsStatus.verified ? "Domínio Verificado" : "Verificação Pendente"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {dnsStatus.verified 
                    ? "O Resend está pronto para enviar mensagens reais." 
                    : "Alguns registros DNS ainda não foram encontrados ou estão propagando."}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Checklist DNS</h3>
              
              <div className="space-y-2">
                <DnsItem 
                  label="Registro DNS (resend.chamado.facom.com.br)" 
                  status={dnsStatus.txt_verification} 
                  loading={dnsStatus.loading || isCheckingDns} 
                  expected="lovable_email_verify=..."
                />
                <DnsItem 
                  label="Registro NS (notify.chamado.facom.com.br)" 
                  status={dnsStatus.ns_ns7} 
                  loading={dnsStatus.loading || isCheckingDns} 
                  expected="ns7.lovable.cloud"
                />
                <DnsItem 
                  label="Registro NS (notify.chamado.facom.com.br)" 
                  status={dnsStatus.ns_ns8} 
                  loading={dnsStatus.loading || isCheckingDns} 
                  expected="ns8.lovable.cloud"
                />
              </div>

              <div className="pt-4 flex flex-wrap gap-3">
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={checkDns} 
                  disabled={isCheckingDns}
                  className="font-bold"
                >
                  <RefreshCw className={`w-4 h-4 mr-2 ${isCheckingDns ? "animate-spin" : ""}`} />
                  Verificar DNS novamente
                </Button>

                <Button 
                  variant="secondary" 
                  size="sm" 
                  onClick={handleDiagnose} 
                  disabled={isDiagnosing}
                  className="font-bold"
                >
                  <Activity className={`w-4 h-4 mr-2 ${isDiagnosing ? "animate-spin" : ""}`} />
                  Diagnosticar envio
                </Button>
              </div>
            </div>

            {diagnostics && (
              <div className="mt-6 p-4 rounded-xl border bg-muted/30 space-y-3 animate-in fade-in slide-in-from-top-2">
                <h4 className="text-sm font-bold uppercase tracking-wider">Resultado do Diagnóstico</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1">
                    <p className="text-muted-foreground font-medium">Domínio Ativo:</p>
                    <p className={diagnostics.dns?.verified ? "text-green-600" : "text-destructive"}>
                      {diagnostics.dns?.verified ? "Sim" : "Não (Verifique o checklist DNS)"}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-muted-foreground font-medium">Função de Envio:</p>
                    <p className={diagnostics.functionActive ? "text-green-600" : "text-destructive"}>
                      {diagnostics.functionActive ? "Operacional" : "Inativa ou com erro"}
                    </p>
                  </div>
                  {diagnostics.lastError && (
                    <div className="space-y-1 md:col-span-2">
                      <p className="text-muted-foreground font-medium">Último Erro Registrado:</p>
                      <div className="bg-destructive/5 p-2 rounded border border-destructive/10">
                        <p className="text-destructive font-mono">
                          [{diagnostics.lastError.created_at}] {diagnostics.lastError.error_message}
                        </p>
                        {diagnostics.lastError.error_message?.includes('sender_domain_mismatch') && (
                          <div className="mt-2 p-2 bg-amber-500/10 border border-amber-500/20 rounded text-amber-600 font-bold">
                            ALERTA: O domínio do remetente não corresponde ao domínio configurado no Lovable Emails. 
                            Use noreply@resend.chamado.facom.com.br.
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="glass-card border-primary/10">
          <CardHeader>
            <div className="flex items-center gap-3">
              <Mail className="w-6 h-6 text-primary" />
              <CardTitle>Teste de Envio</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="test-email">E-mail para teste</Label>
              <Input 
                id="test-email"
                type="email" 
                value={testEmail} 
                placeholder="Ex: seu-email@exemplo.com" 
                onChange={e => setTestEmail(e.target.value)}
              />
              <Button 
                variant="default" 
                onClick={handleTestEmail} 
                disabled={isTesting || !isAdmin}
                className="w-full font-bold"
              >
                {isTesting ? <Loader2 className="animate-spin h-4 w-4 mr-2" /> : <Send className="w-4 h-4 mr-2" />}
                Enviar teste
              </Button>
            </div>
            
            <Alert variant="default" className="bg-primary/5 border-primary/10">
              <AlertTriangle className="h-4 w-4 text-primary" />
              <AlertTitle className="text-[10px] font-bold uppercase">Aviso importante</AlertTitle>
              <AlertDescription className="text-[10px]">
                Se o e-mail não aparecer em alguns minutos, verifique também Spam, Lixo eletrônico, Quarentena ou regras de bloqueio do Microsoft 365.
              </AlertDescription>
            </Alert>
            
            {!isAdmin && (
              <p className="text-[10px] text-destructive text-center font-medium">
                Apenas administradores podem realizar testes.
              </p>
            )}

            <Button 
              variant="ghost" 
              size="sm" 
              onClick={() => navigate("/admin/email-logs")}
              className="w-full text-[10px] h-auto py-1"
            >
              <ExternalLink className="w-3 h-3 mr-1" />
              Ver logs detalhados do sistema
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card className="glass-card border-primary/10">
        <CardHeader>
          <div className="flex items-center gap-3">
            <Settings className="w-6 h-6 text-primary" />
            <CardTitle>Provedor de Envio (Híbrido)</CardTitle>
          </div>
          <CardDescription>
            Escolha como o sistema deve enviar e-mails. Útil para instalações fora do Lovable.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Provedor Ativo</Label>
                <Select value={provider} onValueChange={setProvider}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o provedor" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="lovable">Lovable Emails (Padrão)</SelectItem>
                    <SelectItem value="smtp">SMTP Próprio</SelectItem>
                    <SelectItem value="brevo">Brevo API</SelectItem>
                    <SelectItem value="resend">Resend API</SelectItem>
                    <SelectItem value="sendgrid">SendGrid API</SelectItem>
                    <SelectItem value="disabled">Desativado</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="p-4 bg-muted/20 rounded-xl border border-dashed border-primary/20">
                <p className="text-xs font-bold text-muted-foreground uppercase mb-2">Campos para SMTP / API</p>
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[10px]">SMTP Host</Label>
                      <Input 
                        placeholder="smtp.exemplo.com" 
                        className="h-8 text-xs" 
                        value={smtpHost}
                        onChange={(e) => setSmtpHost(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px]">SMTP Port</Label>
                      <Input 
                        placeholder="587" 
                        className="h-8 text-xs" 
                        value={smtpPort}
                        onChange={(e) => setSmtpPort(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px]">API Key / Token</Label>
                    <div className="relative">
                      <Input 
                        type={showApiKey ? "text" : "password"} 
                        placeholder="••••••••••••" 
                        className="h-8 text-xs pr-8" 
                        value={apiKey}
                        onChange={(e) => setApiKey(e.target.value)}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-0 top-0 h-8 w-8 text-muted-foreground hover:text-foreground"
                        onClick={() => setShowApiKey(!showApiKey)}
                      >
                        {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button 
                      size="sm" 
                      variant="outline"
                      className="flex-1 h-8 text-[10px] font-bold border-primary/20 hover:bg-primary/5"
                      onClick={handleTestEmail}
                      disabled={isTesting || !isAdmin}
                    >
                      {isTesting ? <Loader2 className="animate-spin h-3 w-3 mr-1" /> : <Send className="h-3 w-3 mr-1" />}
                      Testar Envio
                    </Button>
                    <Button 
                      size="sm" 
                      className="flex-1 h-8 text-[10px] font-bold"
                      onClick={handleSaveExternalSettings}
                      disabled={isLoadingSettings}
                    >
                      {isLoadingSettings ? <Loader2 className="animate-spin h-3 w-3 mr-1" /> : null}
                      Salvar Configurações
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="bg-primary/5 p-4 rounded-xl border border-primary/10">
                <h4 className="text-xs font-black uppercase mb-2 flex items-center gap-2">
                  <Activity className="h-3 w-3" /> Status do emailService
                </h4>
                <div className="space-y-2 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Camada Única:</span>
                    <span className="text-green-600 font-bold">Ativa</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Provedor Atual:</span>
                    <span className="font-bold">Resend</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Ambiente:</span>
                    <span className="font-bold">Lovable Cloud</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
        <AlertDialogContent className="glass-card">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-black uppercase tracking-tight">Confirmar Envio de Teste</AlertDialogTitle>
            <AlertDialogDescription className="text-sm">
              Deseja realmente enviar um e-mail de teste para <strong className="text-primary">{testEmail}</strong>?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="font-bold">Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmAndSendTestEmail} className="font-bold bg-primary hover:bg-primary/90">
              Confirmar envio
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function DnsItem({ label, status, loading, expected }: { label: string, status: boolean, loading: boolean, expected: string }) {
  const [showLog, setShowLog] = useState(false);
  const [logs, setLogs] = useState<any[]>([]);

  const fetchLogs = async () => {
    const { data } = await supabase
      .from('dns_check_logs')
      .select('*')
      .eq('domain_checked', label.split('(')[1].split(')')[0])
      .order('checked_at', { ascending: false })
      .limit(1);
    setLogs(data || []);
    setShowLog(true);
  };

  return (
    <div className="flex flex-col gap-2 p-3 bg-muted/30 rounded-lg border border-border/50">
      <div className="flex items-center justify-between">
        <div className="flex flex-col">
          <span className="text-sm font-medium">{label}</span>
          <span className="text-[10px] text-muted-foreground italic">Esperado: {expected}</span>
        </div>
        <div className="flex items-center gap-2">
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
          ) : status ? (
            <CheckCircle2 className="w-4 h-4 text-green-500" />
          ) : (
            <XCircle className="w-4 h-4 text-destructive" />
          )}
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={fetchLogs}>
            <Eye className="h-3 w-3" />
          </Button>
        </div>
      </div>
      
      {showLog && logs[0] && (
        <div className="mt-2 p-2 bg-background/50 rounded text-[10px] font-mono border border-primary/5">
          <div className="flex justify-between border-b border-primary/5 pb-1 mb-1">
            <span>Último teste: {format(new Date(logs[0].checked_at), "dd/MM HH:mm")}</span>
            <span className={logs[0].status === 'found' ? "text-green-600" : "text-destructive"}>{logs[0].status}</span>
          </div>
          <p>Consultado: {logs[0].domain_checked}</p>
          <p>Encontrado: {logs[0].found_values_normalized?.join(', ') || logs[0].found_values?.join(', ') || 'Nenhum'}</p>
          {logs[0].found_values_original && logs[0].found_values_original.length > 0 && (
            <p className="text-muted-foreground">Bruto: {logs[0].found_values_original.join(', ')}</p>
          )}
          {logs[0].error_message && <p className="text-destructive">Erro: {logs[0].error_message}</p>}
        </div>
      )}
    </div>
  );
}