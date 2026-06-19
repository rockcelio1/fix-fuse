import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Loader2, ArrowLeft, Send, AlertTriangle, Sparkles } from "lucide-react";
import { renderTemplateSafe, findUnknownVariables, KNOWN_VARIABLES } from "@/lib/notification-template-render";
import { enqueueNotificationSend } from "@/lib/notification-send-queue";
import { NotificationSendQueuePanel } from "@/components/admin/NotificationSendQueuePanel";
import { scenariosForEvent, type PreviewScenario } from "@/lib/notification-preview-scenarios";

interface Template {
  id: string;
  event_key: string;
  display_name: string;
  subject: string;
  body_html: string;
  variables: string[];
}

interface ProfileLite { id: string; email: string; full_name: string | null; }

const SAMPLE_DEFAULTS: Record<string, string> = {
  ticket_id: "00000000-0000-0000-0000-000000000000",
  ticket_number: "12345",
  ticket_title: "Exemplo de chamado",
  title: "Exemplo de chamado",
  ticket_url: "https://chamado.facom.com.br/tickets/12345",
  ticket_status: "Em andamento",
  ticket_priority: "Alta",
  ticket_urgency: "Média",
  ticket_category: "Suporte TI",
  ticket_subcategory: "Acesso",
  ticket_description: "Não consigo acessar o sistema.",
  ticket_created_at: new Date().toLocaleString("pt-BR"),
  ticket_updated_at: new Date().toLocaleString("pt-BR"),
  ticket_closed_at: "",
  sla_due_at: "20/06/2026 09:00",
  sla_status: "Dentro do prazo",
  user_name: "João da Silva",
  user_email: "joao@facom.com.br",
  user_department: "Administrativo",
  user_location: "Sala 12 / Bloco A",
  technician_name: "Maria Técnica",
  tech_name: "Maria Técnica",
  technician_email: "maria@facom.com.br",
  author: "Carlos Atendente",
  comment_text: "Atualização: aguardando peça.",
  closure_reason: "Resolvido pelo técnico",
  resolution_text: "Cabo substituído.",
  duration: "2h 30min",
  evaluation_url: "https://chamado.facom.com.br/avaliar/12345",
  rating: "5",
  system_name: "Chamados FACOM",
  support_email: "suporte@facom.com.br",
  current_date: new Date().toLocaleDateString("pt-BR"),
};

export default function NotificationTemplatePreviewPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [template, setTemplate] = useState<Template | null>(null);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [users, setUsers] = useState<ProfileLite[]>([]);
  const [userId, setUserId] = useState<string>("");
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [rendered, setRendered] = useState<{ subject: string; body: string; missing: string[] } | null>(null);
  const [testEmail, setTestEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const [{ data: tplList }, { data: usersData }] = await Promise.all([
        supabase.from("system_notification_templates" as any).select("*").order("display_name"),
        supabase.from("profiles").select("id,email,full_name").order("full_name").limit(200),
      ]);
      const list = ((tplList as any[]) || []) as Template[];
      setTemplates(list);
      const current = list.find((t) => t.id === id) || list[0] || null;
      setTemplate(current);
      setUsers(((usersData as any[]) || []) as ProfileLite[]);
      setLoading(false);
    })();
  }, [id]);

  const sampleValues = useMemo(() => {
    const user = users.find((u) => u.id === userId);
    const base: Record<string, string> = { ...SAMPLE_DEFAULTS };
    if (user) {
      base.user_name = user.full_name || user.email;
      base.user_email = user.email;
    }
    return { ...base, ...overrides };
  }, [users, userId, overrides]);

  useEffect(() => {
    if (!template) return;
    renderTemplateSafe({
      templateId: template.id,
      templateEventKey: template.event_key,
      subject: template.subject,
      body: template.body_html,
      values: sampleValues,
      context: "admin_preview",
      relatedUserId: userId || null,
    }).then(setRendered);
  }, [template, sampleValues, userId]);

  const usedVariables = useMemo(() => {
    if (!template) return [] as string[];
    const re = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
    const set = new Set<string>();
    const text = (template.subject || "") + " " + (template.body_html || "");
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) set.add(m[1]);
    return [...set];
  }, [template]);

  const unknownVars = useMemo(
    () => (template ? findUnknownVariables(template.subject + " " + template.body_html, template.variables || []) : []),
    [template],
  );

  const sendTest = async () => {
    if (!template || !rendered) return;
    const target = testEmail.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(target)) {
      setTestResult({ ok: false, message: "Informe um e-mail válido para envio de teste." });
      return;
    }
    setSending(true);
    setTestResult(null);
    try {
      const { data, error } = await supabase.rpc("enqueue_email" as any, {
        message: {
          to: target,
          subject: `[TESTE] ${rendered.subject}`,
          html: rendered.body,
          context: `template_test_${template.event_key}`,
          label: `template_test_${template.event_key}`,
          idempotency_key: `template_test:${template.id}:${Date.now()}`,
          metadata: { source: "notification_template_preview", template_id: template.id },
        },
      } as any);
      if (error) throw error;
      const ok = (data as any)?.success !== false;
      setTestResult({
        ok,
        message: ok ? `Notificação de teste enfileirada para ${target}.` : `Falha: ${(data as any)?.error || "desconhecida"}`,
      });
      if (ok) {
        toast.success("Teste enviado");
        await supabase.from("notification_template_audit_logs" as any).insert({
          template_id: template.id,
          template_event_key: template.event_key,
          action: "test_sent",
          metadata: { recipient: target },
        });
      } else {
        toast.error("Falha no envio de teste");
      }
    } catch (e: any) {
      setTestResult({ ok: false, message: e?.message || "Erro inesperado." });
      toast.error("Erro ao enviar teste", { description: e?.message });
    } finally {
      setSending(false);
    }
  };

  if (loading) return <div className="flex items-center justify-center h-96"><Loader2 className="h-8 w-8 animate-spin" /></div>;
  if (!template) return <div className="p-8">Template não encontrado.</div>;

  const previewHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:Inter,Arial,sans-serif;color:#111827;margin:0;background:#f3f4f6}
    .shell{max-width:640px;margin:16px auto;background:#fff;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden}
    .subject{padding:12px 16px;border-bottom:1px solid #e5e7eb;background:#f9fafb;font-size:13px;color:#374151}
  </style></head><body>
    <div class="shell">
      <div class="subject"><b>Assunto:</b> ${rendered?.subject || "(sem assunto)"}</div>
      ${rendered?.body || ""}
    </div></body></html>`;

  return (
    <div className="container max-w-6xl px-3 sm:px-6 py-4 sm:py-8 space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate("/admin/notification-templates")}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Voltar
        </Button>
        <h1 className="text-xl font-bold">Pré-visualização — {template.display_name}</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-4">
        <Card>
          <CardHeader><CardTitle className="text-base">Dados da renderização</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label>Template</Label>
              <Select value={template.id} onValueChange={(v) => navigate(`/admin/notification-templates/${v}/preview`)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {templates.map((t) => <SelectItem key={t.id} value={t.id}>{t.display_name}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground mt-1">Evento: <code>{template.event_key}</code></p>
            </div>
            <div>
              <Label>Usuário (preenche {`{{user_name}}`} / {`{{user_email}}`})</Label>
              <Select value={userId} onValueChange={setUserId}>
                <SelectTrigger><SelectValue placeholder="Selecione um usuário…" /></SelectTrigger>
                <SelectContent>
                  {users.map((u) => (
                    <SelectItem key={u.id} value={u.id}>{u.full_name || u.email}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2 pt-2 border-t">
              <Label className="text-xs">Variáveis usadas neste template</Label>
              {usedVariables.length === 0 && <p className="text-xs text-muted-foreground">Nenhuma variável detectada.</p>}
              {usedVariables.map((k) => (
                <div key={k}>
                  <Label className="text-[11px] font-mono">{`{{${k}}}`}{!KNOWN_VARIABLES.has(k) && !(template.variables||[]).includes(k) && (
                    <Badge variant="destructive" className="ml-2 text-[10px]">desconhecida</Badge>
                  )}</Label>
                  <Input
                    value={overrides[k] ?? sampleValues[k] ?? ""}
                    onChange={(e) => setOverrides({ ...overrides, [k]: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          {unknownVars.length > 0 && (
            <div className="p-3 border border-destructive/50 bg-destructive/10 text-destructive rounded-md text-sm flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 mt-0.5" />
              <div>Variáveis desconhecidas: {unknownVars.map((v) => <code key={v} className="mx-1">{`{{${v}}}`}</code>)}</div>
            </div>
          )}
          {rendered?.missing.length ? (
            <div className="p-3 border border-amber-400/60 bg-amber-50 text-amber-900 rounded-md text-sm">
              Variáveis sem valor no render atual (substituídas por vazio e registradas): {rendered.missing.join(", ")}
            </div>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pré-visualização</CardTitle>
              <CardDescription>Renderização com os valores selecionados ao lado.</CardDescription>
            </CardHeader>
            <CardContent>
              <iframe sandbox="" srcDoc={previewHtml}
                className="w-full min-h-[420px] border rounded-md bg-white" title="Preview" />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Enviar notificação de teste</CardTitle>
              <CardDescription>Dispara o template atual para o e-mail informado usando o pipeline real de envio.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2 flex-wrap">
                <Input
                  type="email"
                  placeholder="destinatario@exemplo.com"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  className="max-w-sm"
                />
                <Button onClick={sendTest} disabled={sending}>
                  {sending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
                  Enviar teste
                </Button>
              </div>
              {testResult && (
                <div className={`p-3 rounded-md text-sm flex items-start gap-2 ${
                  testResult.ok ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                : "bg-destructive/10 text-destructive border border-destructive/40"
                }`}>
                  {testResult.ok ? <CheckCircle2 className="h-4 w-4 mt-0.5" /> : <AlertTriangle className="h-4 w-4 mt-0.5" />}
                  <span>{testResult.message}</span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
