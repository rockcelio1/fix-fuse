import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Settings, Loader2, Send } from "lucide-react";

export const Route = createFileRoute("/admin/email-settings")({
  component: EmailSettingsPage,
});

function EmailSettingsPage() {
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
      console.log("Iniciando teste de e-mail para:", testEmail);
      
      const { data, error } = await supabase.functions.invoke("send-system-email", {
        body: { 
          to: testEmail,
          subject: 'Teste de envio - FACOM Service Desk',
          message: 'Este é um e-mail de teste do sistema FACOM Service Desk. Se você recebeu esta mensagem, as configurações de SMTP estão corretas.'
        }
      });
      
      if (error) {
        console.error("Erro na chamada da Edge Function:", error);
        toast.error(`Falha ao chamar função de envio: ${error.message}`);
        return;
      }
      
      if (data?.success) {
        toast.success(data.message || "E-mail de teste enviado com sucesso.");
      } else {
        console.error("Erro retornado pela função:", data?.error);
        toast.error(`Falha no envio: ${data?.error || "Erro desconhecido"}`);
      }
    } catch (error: any) {
      console.error("Erro técnico capturado:", error);
      toast.error(`Erro técnico ao testar SMTP: ${error.message || "Verifique as configurações no backend."}`);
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
            <CardTitle>Teste de Envio</CardTitle>
          </div>
          <CardDescription>As configurações SMTP ficam protegidas no backend. Informe apenas um e-mail para testar o envio.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="p-4 bg-primary/5 rounded-xl border border-primary/10 mb-4">
            <p className="text-sm font-medium text-primary">Informação de Segurança</p>
            <p className="text-xs text-muted-foreground mt-1">
              Por motivos de segurança, o host, porta e credenciais do servidor SMTP são gerenciados apenas no backend (Secrets).
            </p>
          </div>
          
          <div className="space-y-2">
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