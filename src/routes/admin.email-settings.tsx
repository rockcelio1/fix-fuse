import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { emailService } from "@/utils/emailService";
import { Settings, Loader2, Send, CheckCircle2, XCircle, RefreshCw, Mail, History, Activity, AlertTriangle, ExternalLink } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function EmailSettingsPage() {
  const [testEmail, setTestEmail] = useState("");
  const [isTesting, setIsTesting] = useState(false);
  const [isCheckingDns, setIsCheckingDns] = useState(false);
  const [isDiagnosing, setIsDiagnosing] = useState(false);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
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
    checkDns();
  }, []);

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
      toast.error("Informe um e-mail para o teste");
      return;
    }
    
    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(testEmail)) {
      toast.error("Formato de e-mail inválido");
      return;
    }

    setIsTesting(true);
    
    try {
      const result = await emailService.sendTestEmail(testEmail);
      
      if (result.success) {
        if (result.status === 'queued') {
          toast.success("E-mail colocado na fila de envio. Aguarde alguns minutos.", {
            action: {
              label: "Ver logs",
              onClick: () => navigate("/admin/email-logs")
            }
          });
        } else {
          toast.success("E-mail enviado com sucesso.");
        }
      } else {
        toast.error(`Falha no envio: ${result.error || "Erro desconhecido"}`);
      }
    } catch (error: any) {
      toast.error(`Erro ao enviar pelo Lovable Emails: ${error.message}`);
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
      
      // 2. Check if function exists
      const { data: funcCheck } = await supabase.rpc('enqueue_email', { 
        message: { to: 'check@test.com', subject: 'Ping', context: 'ping' } 
      });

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
        functionActive: !!funcCheck,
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
    <div className="space-y-6 max-w-4xl mx-auto p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-black tracking-tighter facom-text-shimmer uppercase">Configuração de e-mail</h1>
        <Button 
          variant="outline" 
          onClick={() => navigate("/admin/email-logs")}
          className="font-bold"
        >
          <History className="w-4 h-4 mr-2" />
          Ver Logs de Envio
        </Button>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="glass-card border-primary/10 md:col-span-2">
          <CardHeader>
            <div className="flex items-center gap-3">
              <Settings className="w-6 h-6 text-primary" />
              <CardTitle>Status do Domínio</CardTitle>
            </div>
            <CardDescription>
              Domínio de envio: <strong>chamado.facom.com.br</strong><br />
              Remetente padrão: <strong>FACOM Service Desk &lt;noreply@chamado.facom.com.br&gt;</strong>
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
                    ? "O Lovable Emails está pronto para enviar mensagens reais." 
                    : "Alguns registros DNS ainda não foram encontrados ou estão propagando."}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Checklist DNS</h3>
              
              <div className="space-y-2">
                <DnsItem 
                  label="Registro TXT (_lovable-email)" 
                  status={dnsStatus.txt_verification} 
                  loading={dnsStatus.loading || isCheckingDns} 
                />
                <DnsItem 
                  label="Registro NS (ns7.lovable.cloud)" 
                  status={dnsStatus.ns_ns7} 
                  loading={dnsStatus.loading || isCheckingDns} 
                />
                <DnsItem 
                  label="Registro NS (ns8.lovable.cloud)" 
                  status={dnsStatus.ns_ns8} 
                  loading={dnsStatus.loading || isCheckingDns} 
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
                      <p className="text-destructive font-mono bg-destructive/5 p-2 rounded border border-destructive/10">
                        [{diagnostics.lastError.created_at}] {diagnostics.lastError.error_message}
                      </p>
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
    </div>
  );
}

function DnsItem({ label, status, loading }: { label: string, status: boolean, loading: boolean }) {
  return (
    <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg border border-border/50">
      <span className="text-sm font-medium">{label}</span>
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
      ) : status ? (
        <CheckCircle2 className="w-4 h-4 text-green-500" />
      ) : (
        <XCircle className="w-4 h-4 text-destructive" />
      )}
    </div>
  );
}