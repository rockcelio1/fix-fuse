import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Mail, Save, CheckCircle2, Loader2, BellRing } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

export const Route = createFileRoute("/admin/email-settings" as any)({
  component: EmailSettingsPage,
});

function EmailSettingsPage() {
  const queryClient = useQueryClient();
  const [senderEmail, setSenderEmail] = useState("");

  const { data: settings, isLoading } = useQuery({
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

  const updateSettingMutation = useMutation({
    mutationFn: async ({ id, is_enabled }: { id: string; is_enabled: boolean }) => {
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
  });

  const updateSenderMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("email_notifications_settings")
        .update({ sender_email: senderEmail })
        .neq("id", "00000000-0000-0000-0000-000000000000"); // Update all for now
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("E-mail de envio atualizado");
    },
  });

  if (isLoading) return <div className="p-8">Carregando...</div>;

  return (
    <div className="space-y-6 max-w-4xl mx-auto p-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Configurações de E-mail</h1>
          <p className="text-muted-foreground">Gerencie as notificações automáticas do sistema.</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Mail className="w-6 h-6 text-primary" />
            <CardTitle>E-mail do Remetente</CardTitle>
          </div>
          <CardDescription>Defina qual e-mail será usado para enviar as notificações.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>E-mail para envio</Label>
            <div className="flex gap-2">
              <Input 
                type="email" 
                value={senderEmail} 
                placeholder="exemplo@facom.com" 
                onChange={e => setSenderEmail(e.target.value)}
              />
              <Button onClick={() => updateSenderMutation.mutate()}>
                Salvar
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <BellRing className="w-6 h-6 text-primary" />
            <CardTitle>Processos e Notificações</CardTitle>
          </div>
          <CardDescription>Escolha em quais etapas o usuário receberá notificações por e-mail.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            {settings?.map((setting) => (
              <div key={setting.id} className="flex items-center justify-between py-2 border-b last:border-0">
                <div className="space-y-0.5">
                  <div className="font-medium">{setting.description}</div>
                  <div className="text-xs text-muted-foreground uppercase">{setting.event_type}</div>
                </div>
                <Switch 
                  checked={setting.is_enabled} 
                  onCheckedChange={(val) => updateSettingMutation.mutate({ id: setting.id, is_enabled: val })}
                />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
