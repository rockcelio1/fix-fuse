import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Loader2, Volume2 } from "lucide-react";

const EVENTS: { key: string; label: string; description: string }[] = [
  { key: "ticket_created", label: "Chamado criado", description: "Quando um novo chamado é aberto." },
  { key: "ticket_assigned", label: "Chamado atribuído", description: "Quando um técnico é designado." },
  { key: "ticket_commented", label: "Novo comentário", description: "Quando há resposta no chamado." },
  { key: "ticket_resolved", label: "Chamado resolvido", description: "Quando o chamado é marcado como resolvido." },
  { key: "ticket_closed", label: "Chamado fechado", description: "Quando o chamado é fechado pelo suporte." },
  { key: "evaluation_pending", label: "Avaliação pendente", description: "Lembrete para avaliar atendimento." },
];

export default function NotificationSoundPrefsPage() {
  const { user } = useCurrentUser();
  const [prefs, setPrefs] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.id) return;
    (async () => {
      const { data } = await supabase
        .from("user_notification_sound_prefs" as any)
        .select("event_key, play_sound")
        .eq("user_id", user.id);
      const map: Record<string, boolean> = {};
      EVENTS.forEach((e) => { map[e.key] = true; });
      ((data as any[]) || []).forEach((p) => { map[p.event_key] = p.play_sound; });
      setPrefs(map);
      setLoading(false);
    })();
  }, [user?.id]);

  const toggle = async (event_key: string, play_sound: boolean) => {
    if (!user?.id) return;
    setPrefs((p) => ({ ...p, [event_key]: play_sound }));
    const { error } = await supabase
      .from("user_notification_sound_prefs" as any)
      .upsert({ user_id: user.id, event_key, play_sound }, { onConflict: "user_id,event_key" });
    if (error) {
      toast.error("Erro ao salvar", { description: error.message });
      setPrefs((p) => ({ ...p, [event_key]: !play_sound }));
    } else {
      toast.success(play_sound ? "Som ativado" : "Som silenciado");
    }
  };

  if (loading) return <div className="flex items-center justify-center h-96"><Loader2 className="h-8 w-8 animate-spin" /></div>;

  return (
    <div className="container max-w-3xl py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Volume2 className="h-6 w-6" /> Som da central de alertas</h1>
        <p className="text-muted-foreground text-sm">Escolha em quais eventos o sino deve emitir som. As preferências aplicam apenas à sua conta.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Eventos</CardTitle>
          <CardDescription>O alerta visual continua sendo exibido, mesmo com o som desativado.</CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          {EVENTS.map((e) => (
            <div key={e.key} className="flex items-center justify-between py-3">
              <div>
                <Label className="text-sm font-medium">{e.label}</Label>
                <p className="text-xs text-muted-foreground">{e.description}</p>
              </div>
              <Switch checked={prefs[e.key] ?? true} onCheckedChange={(v) => toggle(e.key, v)} />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
