import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, RotateCcw, Save, Mail, Bell } from "lucide-react";

interface Template {
  id: string;
  event_key: string;
  display_name: string;
  channel: "email" | "in_app" | "both";
  subject: string;
  body_html: string;
  variables: string[];
  enabled: boolean;
  default_subject: string;
  default_body_html: string;
}

export default function NotificationTemplatesPage() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selected = useMemo(
    () => templates.find((t) => t.id === selectedId) || null,
    [templates, selectedId]
  );

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("system_notification_templates" as any)
      .select("*")
      .order("display_name");
    if (error) toast.error("Erro ao carregar templates");
    setTemplates(((data as any[]) || []) as Template[]);
    if (data?.length && !selectedId) setSelectedId((data[0] as any).id);
    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const update = (patch: Partial<Template>) => {
    if (!selected) return;
    setTemplates((prev) => prev.map((t) => (t.id === selected.id ? { ...t, ...patch } : t)));
  };

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    const { error } = await supabase
      .from("system_notification_templates" as any)
      .update({
        subject: selected.subject,
        body_html: selected.body_html,
        channel: selected.channel,
        enabled: selected.enabled,
      })
      .eq("id", selected.id);
    setSaving(false);
    if (error) {
      toast.error("Erro ao salvar", { description: error.message });
      return;
    }
    toast.success("Template salvo");
  };

  const restoreDefault = () => {
    if (!selected) return;
    update({ subject: selected.default_subject, body_html: selected.default_body_html });
    toast.message("Padrão restaurado (lembre-se de salvar).");
  };

  const previewHtml = useMemo(() => {
    if (!selected) return "";
    // Valores fictícios para demonstração. Substituímos por TEXTO PURO
    // (sem <mark>) porque variáveis aparecem dentro de atributos HTML
    // como href="..."; injetar marcação ali quebra os links e faz os
    // botões serem renderizados como URLs em texto.
    const sample: Record<string, string> = {
      ticket_id: "00000000-0000-0000-0000-000000000000",
      ticket_number: "12345",
      ticket_title: "Exemplo de chamado",
      user_name: "João da Silva",
      technician_name: "Maria Técnica",
    };
    let s = selected.body_html;
    selected.variables?.forEach((v) => {
      s = s.replaceAll(`{{${v}}}`, sample[v] ?? `[${v}]`);
    });
    return `<!doctype html><html><head><meta charset="utf-8"><style>
      body{font-family:Inter,Arial,sans-serif;color:#111827;margin:0;background:#f3f4f6}
      .email-shell{max-width:640px;margin:16px auto;background:#fff;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden}
      a{display:inline-block}
    </style></head><body><div class="email-shell">${s}</div></body></html>`;
  }, [selected]);



  if (loading) {
    return <div className="flex items-center justify-center h-96"><Loader2 className="h-8 w-8 animate-spin" /></div>;
  }

  return (
    <div className="container max-w-7xl px-3 sm:px-6 py-4 sm:py-8 space-y-4 sm:space-y-6">
      <div>
        <h1 className="font-bold">Configuração de Notificações do Sistema</h1>
        <p className="text-muted-foreground text-sm">
          Edite o assunto e o corpo HTML aplicado a e-mails e à central de alertas in-app. Variáveis disponíveis são substituídas no envio.
        </p>
      </div>

      {/* Layout fluido: coluna única em mobile, sidebar + editor a partir de lg.
          A coluna de eventos vira uma lista horizontal rolável em telas estreitas
          para preservar visibilidade sem ocupar a altura toda. */}
      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-4 lg:gap-6">
        <Card>
          <CardHeader><CardTitle className="text-base">Eventos</CardTitle></CardHeader>
          <CardContent className="space-y-1 p-2">
            {templates.map((t) => (
              <button
                key={t.id}
                onClick={() => setSelectedId(t.id)}
                className={`w-full text-left p-3 rounded-md transition-colors ${
                  t.id === selectedId ? "bg-primary/10 border border-primary/30" : "hover:bg-muted"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-sm">{t.display_name}</span>
                  {!t.enabled && <Badge variant="outline" className="text-[10px]">off</Badge>}
                </div>
                <code className="text-[11px] text-muted-foreground">{t.event_key}</code>
              </button>
            ))}
          </CardContent>
        </Card>

        {selected && (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>{selected.display_name}</CardTitle>
                  <CardDescription><code>{selected.event_key}</code></CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Switch checked={selected.enabled} onCheckedChange={(v) => update({ enabled: v })} />
                  <Label className="text-xs">Ativo</Label>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label>Canal</Label>
                  <Select value={selected.channel} onValueChange={(v) => update({ channel: v as any })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="both"><Mail className="h-3.5 w-3.5 inline mr-1" /><Bell className="h-3.5 w-3.5 inline mr-1" /> E-mail + In-app</SelectItem>
                      <SelectItem value="email"><Mail className="h-3.5 w-3.5 inline mr-1" /> Apenas e-mail</SelectItem>
                      <SelectItem value="in_app"><Bell className="h-3.5 w-3.5 inline mr-1" /> Apenas in-app</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Variáveis disponíveis</Label>
                  <div className="flex flex-wrap gap-1 pt-2">
                    {(selected.variables || []).map((v) => (
                      <Badge key={v} variant="secondary" className="cursor-pointer font-mono text-[11px]"
                        onClick={() => navigator.clipboard.writeText(`{{${v}}}`)}>
                        {`{{${v}}}`}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <Label>Assunto</Label>
                <Input value={selected.subject} onChange={(e) => update({ subject: e.target.value })} />
              </div>

              <Tabs defaultValue="html">
                <TabsList>
                  <TabsTrigger value="html">HTML</TabsTrigger>
                  <TabsTrigger value="preview">Pré-visualização</TabsTrigger>
                </TabsList>
                <TabsContent value="html">
                  <Textarea
                    value={selected.body_html}
                    onChange={(e) => update({ body_html: e.target.value })}
                    className="font-mono text-xs w-full max-w-full min-h-[clamp(220px,40vh,420px)]"
                  />
                </TabsContent>
                <TabsContent value="preview">
                  {/* Pré-visualização com altura fluida e largura total para
                      evitar overflow horizontal em telas estreitas. */}
                  <iframe
                    sandbox=""
                    srcDoc={previewHtml}
                    className="w-full max-w-full min-h-[clamp(260px,55vh,560px)] border rounded-md bg-white"
                    title="Pré-visualização do template"
                  />
                </TabsContent>
              </Tabs>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t">
                <Button variant="outline" onClick={restoreDefault}>
                  <RotateCcw className="h-4 w-4 mr-2" /> Restaurar padrão
                </Button>
                <Button onClick={save} disabled={saving}>
                  {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                  Salvar
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
