import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Bell, Save } from "lucide-react";
import { useAlertIntervals } from "@/hooks/use-alert-intervals";
import { useState, useEffect } from "react";
import { toast } from "sonner";

export function AlertIntervalsCard() {
  const { intervals, save } = useAlertIntervals();
  const [local, setLocal] = useState(intervals);
  const [saving, setSaving] = useState(false);

  useEffect(() => setLocal(intervals), [intervals]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await save(local);
      toast.success("Tempos de alerta atualizados");
    } catch (e: any) {
      toast.error("Erro ao salvar", { description: e.message });
    } finally {
      setSaving(false);
    }
  };

  const Field = ({
    label,
    description,
    field,
  }: {
    label: string;
    description: string;
    field: keyof typeof local;
  }) => (
    <div className="flex flex-col md:flex-row md:items-center justify-between py-3 border-b last:border-0 gap-3">
      <div className="space-y-0.5">
        <Label className="text-sm font-bold">{label}</Label>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="flex items-center gap-2">
        <Input
          type="number"
          min={1}
          max={1440}
          className="w-24"
          value={local[field] as number}
          onChange={(e) => setLocal((p) => ({ ...p, [field]: Math.max(1, parseInt(e.target.value || "0", 10)) }))}
        />
        <span className="text-xs text-muted-foreground">min</span>
      </div>
    </div>
  );

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-primary" />
          <CardTitle>Tempos de Re-Alerta</CardTitle>
        </div>
        <CardDescription>
          Tempo em minutos para que cada alerta volte a tocar e piscar, caso não tenha sido atendido.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="flex items-center justify-between py-3 border-b gap-3">
          <div className="space-y-0.5">
            <Label className="text-sm font-bold">Re-alerta ativado</Label>
            <p className="text-xs text-muted-foreground">Quando desativado, alertas só tocam uma vez por notificação.</p>
          </div>
          <Switch checked={local.enabled} onCheckedChange={(v) => setLocal((p) => ({ ...p, enabled: v }))} />
        </div>

        <Field label="Alerta crítico / urgente" description="Notificações marcadas como críticas ou urgentes." field="critical_minutes" />
        <Field label="Relatórios de erro" description="Itens reportados via 'Relatório de Erro'." field="issue_report_minutes" />
        <Field label="Chamados" description="Novos chamados, atribuições e respostas pendentes." field="ticket_minutes" />
        <Field label="Padrão (demais alertas)" description="Tempo usado quando nenhuma categoria se aplica." field="default_minutes" />

        <div className="pt-4 flex justify-end">
          <Button onClick={handleSave} disabled={saving}>
            <Save className="h-4 w-4 mr-2" />
            {saving ? "Salvando..." : "Salvar tempos"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
