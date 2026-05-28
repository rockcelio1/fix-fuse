import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { BellRing, Settings, Loader2, Send } from "lucide-react";


export const Route = createFileRoute("/admin/email-settings")({
  component: EmailSettingsPage,
});

function EmailSettingsPage() {
  const queryClient = useQueryClient();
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

  const { data: settings, isLoading: isLoadingSettings } = useQuery({
    queryKey: ["email_notifications_settings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("email_notifications_settings")
        .select("*")
        .order("created_at");
      if (error) throw error;
      if (data && data.length > 0) {
        // We don't need to set senderEmail anymore as it's handled in the backend
      }

      return data;
    },
  });


  const updateSettingMutation = useMutation({
    mutationFn: async ({ id, is_enabled }: { id: string; is_enabled: boolean }) => {
      if (!isAdmin) throw new Error("Você não possui permissão para alterar configurações de e-mail.");
      const { error } = await supabase
        .from("email_notifications_settings")
        .update({ is_enabled })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["email_notifications_settings"] });
      toast.success("Configuração atualizada");
    },
    onError: (error: any) => {
      toast.error(error.message);
    }
  });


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
      const { data, error } = await supabase.functions.invoke("send-system-email", {

        body: { 
          testEmail
        }
      });
      
      if (error) throw error;
      
      if (data.success) {
        toast.success("E-mail de teste enviado com sucesso.");
      } else {
        throw new Error(data.error || "Erro desconhecido");
      }
    } catch (error: any) {
      console.error("Erro no teste de SMTP:", error);
      toast.error("Não foi possível enviar o e-mail. Verifique as variáveis SMTP configuradas no backend.");
    } finally {
      setIsTesting(false);
      // O log agora é feito dentro da função test-smtp-settings via service role
    }
  };

  if (isLoadingSettings || isAdmin === null) return <div className="p-8">Carregando configurações...</div>;

  return (
    <div className="space-y-6 max-w-5xl mx-auto p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-black tracking-tighter facom-text-shimmer uppercase">Configuração de envio de e-mail</h1>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="glass-card border-primary/10">
          <CardHeader>
            <div className="flex items-center gap-3">
              <Settings className="w-6 h-6 text-primary" />
              <CardTitle>Status do Sistema</CardTitle>
            </div>
            <CardDescription>As configurações SMTP ficam protegidas no backend. Informe apenas um e-mail para testar o envio.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="p-4 bg-primary/5 rounded-xl border border-primary/10 mb-4">
              <p className="text-sm font-medium text-primary">Informação de Segurança</p>
              <p className="text-xs text-muted-foreground mt-1">
                Por motivos de segurança, o host, porta e credenciais do servidor SMTP não são mais gerenciados por esta tela e estão armazenados de forma criptografada no servidor.
              </p>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="test-email">E-mail para teste</Label>
              <div className="flex gap-2">
                <Input 
                  id="test-email"
                  type="email" 
                  value={testEmail} 
                  placeholder="Informa o e-mail para o teste" 
                  onChange={e => setTestEmail(e.target.value)}
                />
                <Button 
                  variant="default" 
                  onClick={handleTestEmail} 
                  disabled={isTesting || !isAdmin}
                  className="font-bold"
                >
                  {isTesting ? <Loader2 className="animate-spin h-4 w-4 mr-2" /> : <Send className="w-4 h-4 mr-2" />}
                  Enviar e-mail de teste
                </Button>
              </div>
            </div>

            {!isAdmin && (
              <p className="text-xs text-destructive text-center mt-2">
                Você não possui permissão para testar as configurações de e-mail.
              </p>
            )}
          </CardContent>
        </Card>


        <div className="space-y-6">

          <Card className="glass-card border-primary/10">
            <CardHeader>
              <div className="flex items-center gap-3">
                <BellRing className="w-6 h-6 text-primary" />
                <CardTitle>Notificações Ativas</CardTitle>
              </div>
              <CardDescription>Escolha quais eventos disparam e-mails automáticos.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {settings?.map((s) => (
                  <div key={s.id} className="flex items-center justify-between p-4 border border-primary/5 rounded-xl bg-primary/5">
                    <div>
                      <p className="font-bold text-sm">{s.description}</p>
                      <p className="text-[9px] text-muted-foreground uppercase tracking-widest font-black">{s.event_type}</p>
                    </div>
                    <Switch 
                      checked={s.is_enabled} 
                      disabled={!isAdmin}
                      onCheckedChange={(val) => updateSettingMutation.mutate({ id: s.id, is_enabled: val })} 
                    />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
