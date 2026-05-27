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
import { Mail, BellRing } from "lucide-react";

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
        .neq("id", "00000000-0000-0000-0000-000000000000"); 
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("E-mail de envio atualizado");
    },
  });

  if (isLoading) return <div className="p-8">Carregando configurações...</div>;

  return (
    <div className="space-y-6 max-w-4xl mx-auto p-6">
      <h1 className="text-3xl font-bold tracking-tight facom-text-shimmer">Configurações de E-mail</h1>
      
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Mail className="w-6 h-6 text-primary" />
            <CardTitle>E-mail do Remetente</CardTitle>
          </div>
          <CardDescription>E-mail utilizado para enviar notificações aos usuários.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            <Input 
              type="email" 
              value={senderEmail} 
              placeholder="exemplo@facom.com" 
              onChange={e => setSenderEmail(e.target.value)}
            />
            <Button onClick={() => updateSenderMutation.mutate()}>Salvar</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <BellRing className="w-6 h-6 text-primary" />
            <CardTitle>Etapas do Chamado</CardTitle>
          </div>
          <CardDescription>Escolha quais eventos disparam e-mails automáticos.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {settings?.map((s) => (
              <div key={s.id} className="flex items-center justify-between p-4 border rounded-lg bg-muted/20">
                <div>
                  <p className="font-bold">{s.description}</p>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest">{s.event_type}</p>
                </div>
                <Switch 
                  checked={s.is_enabled} 
                  onCheckedChange={(val) => updateSettingMutation.mutate({ id: s.id, is_enabled: val })} 
                />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
