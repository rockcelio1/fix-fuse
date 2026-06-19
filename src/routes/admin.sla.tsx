import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchAllUrgencyLevels,
  fetchBusinessHours,
  fetchSlaSettings,
  type UrgencyLevel,
  type BusinessHour,
  type SlaSettings,
} from "@/services/slaService";
import { useCurrentUser } from "@/hooks/use-current-user";

const DAY_LABELS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export default function AdminSlaPage() {
  const { profile, loading: loadingUser } = useCurrentUser();
  const isAdmin = profile?.role === "administrador";

  const [urgencies, setUrgencies] = useState<UrgencyLevel[]>([]);
  const [hours, setHours] = useState<BusinessHour[]>([]);
  const [settings, setSettings] = useState<SlaSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [u, h, s] = await Promise.all([
        fetchAllUrgencyLevels(),
        fetchBusinessHours(),
        fetchSlaSettings(),
      ]);
      setUrgencies(u);
      setHours(h);
      setSettings(s);
    } catch (e: any) {
      toast.error(e?.message ?? "Erro ao carregar SLA");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) load();
  }, [isAdmin]);

  if (loadingUser) return <div className="p-6"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const updateUrgency = async (id: string, patch: Partial<UrgencyLevel>) => {
    setSaving(true);
    const { error } = await (supabase as any).from("sla_urgency_levels").update(patch).eq("id", id);
    setSaving(false);
    if (error) return toast.error("Erro: " + error.message);
    toast.success("Urgência atualizada");
    load();
  };

  const updateHour = async (id: number, patch: Partial<BusinessHour>) => {
    setSaving(true);
    const { error } = await (supabase as any).from("sla_business_hours").update(patch).eq("day_of_week", id);
    setSaving(false);
    if (error) return toast.error("Erro: " + error.message);
    toast.success("Expediente atualizado");
    load();
  };

  const updateSettings = async (patch: Partial<SlaSettings>) => {
    if (!settings) return;
    setSaving(true);
    const { error } = await (supabase as any).from("sla_settings").update(patch).eq("id", settings.id);
    setSaving(false);
    if (error) return toast.error("Erro: " + error.message);
    toast.success("Configurações atualizadas");
    load();
  };

  return (
    <div className="container max-w-6xl py-6 space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Configurações de SLA</h1>
        <p className="text-muted-foreground text-sm">
          Defina níveis de urgência, expediente da empresa e regras de atendimento.
        </p>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
        </div>
      ) : (
        <Tabs defaultValue="urgencies">
          <TabsList>
            <TabsTrigger value="urgencies">Urgências</TabsTrigger>
            <TabsTrigger value="hours">Expediente</TabsTrigger>
            <TabsTrigger value="general">Geral</TabsTrigger>
          </TabsList>

          <TabsContent value="urgencies">
            <Card>
              <CardHeader>
                <CardTitle>Níveis de urgência</CardTitle>
                <CardDescription>
                  Altere nome, cor, tempo de atendimento (em horas úteis) e legenda.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Chave</TableHead>
                      <TableHead>Nome</TableHead>
                      <TableHead>Cor</TableHead>
                      <TableHead>SLA (horas úteis)</TableHead>
                      <TableHead>Legenda</TableHead>
                      <TableHead>Ativo</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {urgencies.map((u) => (
                      <UrgencyRow key={u.id} u={u} onSave={updateUrgency} saving={saving} />
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="hours">
            <Card>
              <CardHeader>
                <CardTitle>Expediente da empresa</CardTitle>
                <CardDescription>
                  O SLA respeita apenas as horas em que a empresa está aberta.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Dia</TableHead>
                      <TableHead>Início</TableHead>
                      <TableHead>Fim</TableHead>
                      <TableHead>Ativo</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {hours.map((h) => (
                      <HourRow key={h.day_of_week} h={h} onSave={updateHour} saving={saving} />
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="general">
            <Card>
              <CardHeader>
                <CardTitle>Configurações gerais</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 max-w-xl">
                {settings && (
                  <>
                    <ToggleRow
                      label="IA classifica urgência automaticamente"
                      checked={settings.ai_classification_enabled}
                      onChange={(v) => updateSettings({ ai_classification_enabled: v })}
                    />
                    <div className="space-y-1">
                      <Label>Confiança mínima da IA ({Math.round(settings.ai_min_confidence * 100)}%)</Label>
                      <Input
                        type="number" min={0} max={1} step={0.05}
                        defaultValue={settings.ai_min_confidence}
                        onBlur={(e) =>
                          updateSettings({ ai_min_confidence: Number(e.target.value) })
                        }
                      />
                    </div>
                    <ToggleRow
                      label="Permitir usuário alterar a sugestão da IA"
                      checked={settings.allow_user_override_ai}
                      onChange={(v) => updateSettings({ allow_user_override_ai: v })}
                    />
                    <ToggleRow
                      label="Exibir pop-up obrigatório para Alta/Crítica"
                      checked={settings.high_priority_popup_enabled}
                      onChange={(v) => updateSettings({ high_priority_popup_enabled: v })}
                    />
                    <ToggleRow
                      label="Recalcular prazo ao alterar urgência"
                      checked={settings.recalculate_on_urgency_change}
                      onChange={(v) => updateSettings({ recalculate_on_urgency_change: v })}
                    />
                    <ToggleRow
                      label="Notificar solicitante quando admin alterar urgência"
                      checked={settings.notify_requester_on_admin_change}
                      onChange={(v) => updateSettings({ notify_requester_on_admin_change: v })}
                    />
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b py-2">
      <Label className="text-sm font-normal">{label}</Label>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

function UrgencyRow({ u, onSave, saving }: { u: UrgencyLevel; onSave: (id: string, patch: Partial<UrgencyLevel>) => void; saving: boolean }) {
  const [name, setName] = useState(u.name);
  const [color, setColor] = useState(u.color);
  const [slaHours, setSlaHours] = useState(u.sla_hours);
  const [legend, setLegend] = useState(u.legend ?? "");
  const [active, setActive] = useState(u.is_active);
  return (
    <TableRow>
      <TableCell className="font-mono text-xs">{u.key}</TableCell>
      <TableCell><Input value={name} onChange={(e) => setName(e.target.value)} className="h-8" /></TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <Input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-8 w-12 p-1" />
          <Input value={color} onChange={(e) => setColor(e.target.value)} className="h-8 w-24" />
        </div>
      </TableCell>
      <TableCell>
        <Input type="number" min={0.5} step={0.5} value={slaHours} onChange={(e) => setSlaHours(Number(e.target.value))} className="h-8 w-24" />
      </TableCell>
      <TableCell><Input value={legend} onChange={(e) => setLegend(e.target.value)} className="h-8" /></TableCell>
      <TableCell><Switch checked={active} onCheckedChange={setActive} /></TableCell>
      <TableCell>
        <Button
          size="sm"
          disabled={saving}
          onClick={() => onSave(u.id, { name, color, sla_hours: slaHours, legend, is_active: active })}
        >
          Salvar
        </Button>
      </TableCell>
    </TableRow>
  );
}

function HourRow({ h, onSave, saving }: { h: BusinessHour; onSave: (id: number, patch: Partial<BusinessHour>) => void; saving: boolean }) {
  const [start, setStart] = useState(h.start_time?.slice(0, 5) ?? "");
  const [end, setEnd] = useState(h.end_time?.slice(0, 5) ?? "");
  const [active, setActive] = useState(h.is_active);
  return (
    <TableRow>
      <TableCell>{DAY_LABELS[h.day_of_week]}</TableCell>
      <TableCell><Input type="time" value={start} onChange={(e) => setStart(e.target.value)} className="h-8 w-32" disabled={!active} /></TableCell>
      <TableCell><Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className="h-8 w-32" disabled={!active} /></TableCell>
      <TableCell><Switch checked={active} onCheckedChange={setActive} /></TableCell>
      <TableCell>
        <Button
          size="sm"
          disabled={saving}
          onClick={() => onSave(h.day_of_week, {
            start_time: active && start ? start : null,
            end_time: active && end ? end : null,
            is_active: active,
          })}
        >
          Salvar
        </Button>
      </TableCell>
    </TableRow>
  );
}
