import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { emailService } from "@/utils/emailService";
import { Settings, Loader2, Send, CheckCircle2, XCircle, RefreshCw, Mail, History } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function EmailSettingsPage() {
  const [testEmail, setTestEmail] = useState("");
  const [isTesting, setIsTesting] = useState(false);
  const [isCheckingDns, setIsCheckingDns] = useState(false);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [dnsStatus, setDnsStatus] = useState({
    txt_verification: false,
    ns_ns7: false,
    ns_ns8: false,
    verified: false,
    loading: true
  });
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
    setIsTesting(true);
    
    try {
      const result = await emailService.sendTestEmail(testEmail);
      
      if (result.success) {
        toast.success("E-mail de teste enviado com sucesso pelo Lovable Emails.");
      } else {
        toast.error(`Não foi possível enviar o e-mail pelo Lovable Emails. ${result.error || ""}`);
      }
    } catch (error: any) {
      toast.error(`Erro ao enviar pelo Lovable Emails: ${error.message}`);
    } finally {
      setIsTesting(false);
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
              Domínio de envio: <strong>chamado.facom.com.br</strong>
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

              <div className="pt-4">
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
              </div>
            </div>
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
            
            {!isAdmin && (
              <p className="text-[10px] text-destructive text-center font-medium">
                Apenas administradores podem realizar testes.
              </p>
            )}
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
