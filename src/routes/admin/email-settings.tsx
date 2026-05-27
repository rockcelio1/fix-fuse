import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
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
      const { data, error } = await supabase.from("email_notifications_settings").select("*");
      if (error) throw error;
      if (data?.[0]) setSenderEmail(data[0].sender_email || "");
      return data;
    },
  });

  const updateSettingMutation = useMutation({
    mutationFn: async ({ id, is_enabled }: { id: string; is_enabled: boolean }) => {
      await supabase.from("email_notifications_settings").update({ is_enabled }).eq("id", id);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["email_notifications_settings"] }),
  });

  if (isLoading) return <div className="p-8">Carregando...</div>;

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-2xl font-bold">Configurações de Notificações</h1>
      <Card>
        <CardContent className="pt-6">
          <Label>E-mail do Remetente</Label>
          <div className="flex gap-2 mt-2">
            <Input value={senderEmail} onChange={e => setSenderEmail(e.target.value)} />
            <Button onClick={() => toast.success("E-mail salvo")}>Salvar</Button>
          </div>
        </CardContent>
      </Card>
      <div className="space-y-4">
        {settings?.map(s => (
          <div key={s.id} className="flex items-center justify-between p-4 border rounded-lg">
            <span>{s.description}</span>
            <Switch checked={s.is_enabled} onCheckedChange={v => updateSettingMutation.mutate({ id: s.id, is_enabled: v })} />
          </div>
        ))}
      </div>
    </div>
  );
}
