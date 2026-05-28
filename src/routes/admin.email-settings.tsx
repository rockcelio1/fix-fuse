import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Settings, Loader2, Send, CheckCircle2 } from "lucide-react";

export default function EmailSettingsPage() {
  const [testEmail, setTestEmail] = useState("");
  const [isTesting, setIsTesting] = useState(false);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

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
  }, []);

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
      console.log("Iniciando teste de e-mail via Lovable Emails para:", testEmail);
      
      const { data, error } = await supabase.functions.invoke("send-email", {
        body: { 
          to: testEmail,
          type: 'test'
        }
      });
      
      if (error) {
        console.error("Erro na chamada da Edge Function:", error);
        toast.error(`Não foi possível enviar o e-mail pelo Lovable Emails. Verifique se o domínio de envio está verificado.`);
        return;
      }
      
      if (data?.success) {
        toast.success("E-mail de teste enviado com sucesso pelo Lovable Emails.");
      } else {
        console.error("Erro retornado pela função:", data?.error);
        toast.error(`Não foi possível enviar o e-mail pelo Lovable Emails. ${data?.error || ""}`);
      }
    } catch (error: any) {
      console.error("Erro técnico capturado:", error);
      toast.error(`Erro ao enviar pelo Lovable Emails: ${error.message}`);
    } finally {
      setIsTesting(false);
    }
  };

  if (isAdmin === null) return <div className="p-8">Carregando configurações...</div>;

  return (
    <div className="space-y-6 max-w-2xl mx-auto p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-black tracking-tighter facom-text-shimmer uppercase">Configuração de e-mail</h1>
      </div>
      
      <Card className="glass-card border-primary/10">
        <CardHeader>
          <div className="flex items-center gap-3">
            <Settings className="w-6 h-6 text-primary" />
            <CardTitle>Status do Sistema</CardTitle>
          </div>
          <CardDescription>
            O envio de e-mails está configurado pelo Lovable Emails. As configurações SMTP foram desativadas.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2 p-4 bg-green-500/10 rounded-xl border border-green-500/20 mb-4">
            <CheckCircle2 className="w-5 h-5 text-green-500" />
            <div>
              <p className="text-sm font-medium text-green-600">Lovable Emails Ativo</p>
              <p className="text-xs text-muted-foreground">
                O sistema está utilizando a infraestrutura nativa para todos os disparos.
              </p>
            </div>
          </div>
          
          <div className="space-y-2 pt-4 border-t">
            <Label htmlFor="test-email">E-mail para teste</Label>
            <div className="flex flex-col gap-3 sm:flex-row sm:gap-2">
              <Input 
                id="test-email"
                type="email" 
                value={testEmail} 
                placeholder="Ex: seu-email@exemplo.com" 
                onChange={e => setTestEmail(e.target.value)}
                className="flex-1"
              />
              <Button 
                variant="default" 
                onClick={handleTestEmail} 
                disabled={isTesting || !isAdmin}
                className="font-bold whitespace-nowrap"
              >
                {isTesting ? <Loader2 className="animate-spin h-4 w-4 mr-2" /> : <Send className="w-4 h-4 mr-2" />}
                Enviar e-mail de teste
              </Button>
            </div>
          </div>

          {!isAdmin && (
            <p className="text-xs text-destructive text-center mt-2 font-medium">
              Você não possui permissão para testar as configurações de e-mail.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
