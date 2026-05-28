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
import { Mail, BellRing, Settings, Loader2, Send } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/admin/email-settings")({
  component: EmailSettingsPage,
});

function EmailSettingsPage() {
  const queryClient = useQueryClient();
  const [senderEmail, setSenderEmail] = useState("");
  const [smtpConfig, setSmtpConfig] = useState({
    host: "",
    port: 587,
    user: "",
    password: "",
    encryption: "tls",
    sender_email: "",
    is_active: true
  });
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
        .select("role")
        .eq("id", user.id)
        .single();
      
      setIsAdmin(profile?.role === "admin" || profile?.role === "administrador" || profile?.role === "administrator");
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
        setSenderEmail(data[0].sender_email || "");
      }
      return data;
    },
  });

  const { data: smtpData, isLoading: isLoadingSmtp } = useQuery({
    queryKey: ["smtp_settings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("smtp_settings")
        .select("*")
        .eq("is_active", true)
        .maybeSingle();
      if (error) throw error;
      if (data) {
        setSmtpConfig({
          host: data.host,
          port: data.port,
          user: data.user,
          password: data.password,
          encryption: data.encryption || "tls",
          sender_email: data.sender_email || "",
          is_active: data.is_active
        });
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

  const saveSmtpMutation = useMutation({
    mutationFn: async () => {
      if (!isAdmin) throw new Error("Você não possui permissão para alterar configurações de e-mail.");
      
      if (smtpData) {
        const { error } = await supabase
          .from("smtp_settings")
          .update(smtpConfig)
          .eq("id", smtpData.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("smtp_settings")
          .insert([smtpConfig]);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["smtp_settings"] });
      toast.success("Configurações SMTP salvas com sucesso!");
    },
    onError: (error: any) => {
      if (error.message.includes("violates row-level security policy")) {
        toast.error("Seu usuário não tem permissão para salvar configurações SMTP. Verifique se está logado como administrador.");
      } else {
        toast.error("Erro ao salvar SMTP: " + error.message);
      }
    }
  });

  const handleTestEmail = async () => {
    if (!isAdmin) {
      toast.error("Você não possui permissão para testar configurações de e-mail.");
      return;
    }
    if (!smtpData) {
      toast.error("Salve as configurações antes de testar o envio.");
      return;
    }
    if (!testEmail) {
      toast.error("Informe um e-mail para o teste");
      return;
    }
    setIsTesting(true);
    let status = 'failure';
    let message = '';
    
    try {
      const { data, error } = await supabase.functions.invoke("send-ticket-email", {
        body: { 
          recipientEmail: testEmail, 
          type: "test", 
          ticketNumber: "TEST-001",
          useSmtp: true 
        }
      });
      
      if (error) throw error;
      
      if (data.success) {
        status = 'success';
        toast.success("E-mail de teste enviado com sucesso.");
      } else {
        message = data.error || "Erro desconhecido";
        throw new Error(message);
      }
    } catch (error: any) {
      message = error.message;
      toast.error("Não foi possível enviar o e-mail. Confira host, porta, criptografia, usuário e senha.");
    } finally {
      // Log the test result
      const { data: { user } } = await supabase.auth.getUser();
      await supabase.from('smtp_test_logs').insert([{
        smtp_setting_id: smtpData?.id,
        test_email: testEmail,
        status,
        message,
        tested_by: user?.id
      }]);
      
      setIsTesting(false);
    }
  };

  if (isLoadingSettings || isLoadingSmtp || isAdmin === null) return <div className="p-8">Carregando configurações...</div>;

  return (
    <div className="space-y-6 max-w-5xl mx-auto p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-black tracking-tighter facom-text-shimmer uppercase">Configurações de E-mail</h1>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="glass-card border-primary/10">
          <CardHeader>
            <div className="flex items-center gap-3">
              <Settings className="w-6 h-6 text-primary" />
              <CardTitle>Configuração SMTP</CardTitle>
            </div>
            <CardDescription>Configure o servidor SMTP para envio de comunicações do sistema.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Servidor Host</Label>
                <Input 
                  value={smtpConfig.host} 
                  onChange={e => setSmtpConfig({...smtpConfig, host: e.target.value})}
                  placeholder="smtp.exemplo.com"
                />
              </div>
              <div className="space-y-2">
                <Label>Porta</Label>
                <Input 
                  type="number"
                  value={smtpConfig.port} 
                  onChange={e => setSmtpConfig({...smtpConfig, port: parseInt(e.target.value)})}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Usuário / E-mail</Label>
              <Input 
                value={smtpConfig.user} 
                onChange={e => setSmtpConfig({...smtpConfig, user: e.target.value})}
                placeholder="usuario@facom.com.br"
              />
            </div>
            <div className="space-y-2">
              <Label>Senha</Label>
              <Input 
                type="password"
                value={smtpConfig.password} 
                onChange={e => setSmtpConfig({...smtpConfig, password: e.target.value})}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Criptografia</Label>
                <Select 
                  value={smtpConfig.encryption} 
                  onValueChange={v => {
                    let newPort = smtpConfig.port;
                    if (v === "ssl") newPort = 465;
                    else if (v === "tls") newPort = 587;
                    else if (v === "none") newPort = 25;
                    setSmtpConfig({...smtpConfig, encryption: v, port: newPort});
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tls">TLS (STARTTLS)</SelectItem>
                    <SelectItem value="ssl">SSL</SelectItem>
                    <SelectItem value="none">Nenhuma</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>E-mail Remetente</Label>
                <Input 
                  value={smtpConfig.sender_email} 
                  onChange={e => setSmtpConfig({...smtpConfig, sender_email: e.target.value})}
                  placeholder="nao-responder@facom.com.br"
                />
              </div>
            </div>
            <Button 
              className="w-full h-12 font-bold" 
              onClick={() => saveSmtpMutation.mutate()}
              disabled={!isAdmin || saveSmtpMutation.isPending}
            >
              {saveSmtpMutation.isPending ? <Loader2 className="animate-spin h-4 w-4 mr-2" /> : null}
              Salvar Configurações SMTP
            </Button>
            {!isAdmin && (
              <p className="text-xs text-destructive text-center mt-2">
                Você não possui permissão para alterar configurações de e-mail.
              </p>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="glass-card border-primary/10">
            <CardHeader>
              <div className="flex items-center gap-3">
                <Send className="w-6 h-6 text-primary" />
                <CardTitle>Teste de Envio</CardTitle>
              </div>
              <CardDescription>Envie um e-mail de teste para validar suas configurações.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <Input 
                  type="email" 
                  value={testEmail} 
                  placeholder="Email de teste" 
                  onChange={e => setTestEmail(e.target.value)}
                />
                <Button 
                  variant="outline" 
                  onClick={handleTestEmail} 
                  disabled={isTesting || !isAdmin}
                >
                  {isTesting ? <Loader2 className="animate-spin h-4 w-4" /> : "Testar"}
                </Button>
              </div>
            </CardContent>
          </Card>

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
