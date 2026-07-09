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
import { Loader2, ArrowLeft, Send, AlertTriangle, Sparkles, FlaskConical } from "lucide-react";
import { renderTemplateSafe, findUnknownVariables, KNOWN_VARIABLES } from "@/lib/notification-template-render";
import { enqueueNotificationSend } from "@/lib/notification-send-queue";
import { NotificationSendQueuePanel } from "@/components/admin/NotificationSendQueuePanel";
import { scenariosForEvent, type PreviewScenario } from "@/lib/notification-preview-scenarios";
import { TemplateLinkAudit } from "@/components/admin/TemplateLinkAudit";
import { BulkTemplateAudit } from "@/components/admin/BulkTemplateAudit";
import { auditLinks } from "@/lib/notification-link-audit";

interface Template {
  id: string;
  event_key: string;
  display_name: string;
  subject: string;
  body_html: string;
  variables: string[];
}

interface ProfileLite { id: string; email: string; full_name: string | null; }

const ORIGIN = typeof window !== "undefined" ? window.location.origin : "https://chamado.facom.com.br";
const SAMPLE_TICKET_ID = "12345";
const NOW_PT = new Date().toLocaleString("pt-BR");
const TODAY_PT = new Date().toLocaleDateString("pt-BR");

/**
 * Valores de amostra para renderização. Cobre TODAS as variáveis conhecidas
 * do sistema (KNOWN_VARIABLES) para que qualquer template listado em
 * "Configuração de Notificações" seja pré-visualizado sem campos em branco.
 * Links usam a origem atual e o mesmo identificador de chamado, garantindo
 * que os botões de "Abrir chamado" e "Avaliar" funcionem na simulação.
 */
const SAMPLE_DEFAULTS: Record<string, string> = {
  ticket_id: SAMPLE_TICKET_ID,
  ticket_number: SAMPLE_TICKET_ID,
  ticket_title: "Exemplo de chamado",
  title: "Exemplo de chamado",
  ticket_url: `${ORIGIN}/tickets/${SAMPLE_TICKET_ID}`,
  ticket_status: "Em andamento",
  ticket_priority: "Alta",
  ticket_urgency: "Média",
  ticket_category: "Suporte TI",
  ticket_subcategory: "Acesso",
  ticket_description: "Não consigo acessar o sistema.",
  ticket_created_at: NOW_PT,
  ticket_updated_at: NOW_PT,
  ticket_closed_at: NOW_PT,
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
  comment_text: "Atualização: aguardando peça de reposição.",
  closure_reason: "Resolvido pelo técnico",
  resolution_text: "Cabo de rede substituído e conexão testada.",
  duration: "2h 30min",
  evaluation_url: `${ORIGIN}/tickets/${SAMPLE_TICKET_ID}/avaliar`,
  rating: "5",
  system_name: "Chamados FACOM",
  support_email: "suporte@facom.com.br",
  current_date: TODAY_PT,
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
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null);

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

  const sendTest = () => {
    if (!template || !rendered) return;
    const target = testEmail.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(target)) {
      toast.error("Informe um e-mail válido para envio de teste.");
      return;
    }
    // Enfileira sem bloquear a UI — o status aparece no painel de fila abaixo.
    enqueueNotificationSend({
      kind: "test",
      templateId: template.id,
      templateEventKey: template.event_key,
      templateName: template.display_name,
      recipient: target,
      subject: rendered.subject,
      html: rendered.body,
      renderedVariables: sampleValues,
      scenarioId: activeScenarioId,
      context: `template_test_${template.event_key}`,
      metadata: { scenario: activeScenarioId },
    });
    toast.success("Envio de teste adicionado à fila");
    // Auditoria do disparo (best-effort).
    supabase
      .from("notification_template_audit_logs" as any)
      .insert({
        template_id: template.id,
        template_event_key: template.event_key,
        action: "test_sent",
        metadata: { recipient: target, scenario: activeScenarioId },
      })
      .then(() => {}, () => {});
  };

  /** Simulação real (sem gravar, sem enviar) — força a abertura de cada link em nova aba. */
  const runDryRunTest = () => {
    if (!rendered) return;
    const links = auditLinks(rendered.body);
    const broken = links.filter((l) => !l.ok);
    if (broken.length) {
      toast.error(`Foram encontrados ${broken.length} link(s) inválidos. Corrija antes de publicar.`);
    } else {
      toast.success(`OK: ${links.length} link(s) validados contra as rotas do sistema.`);
    }
    // Abre cada link válido em nova aba (o usuário precisa permitir pop-ups uma vez).
    links
      .filter((l) => l.ok && !l.href.startsWith("mailto:") && !l.href.startsWith("tel:"))
      .slice(0, 8) // trava de segurança para não abrir 50 abas
      .forEach((l) => window.open(l.href, "_blank", "noopener,noreferrer"));
  };


  const applyScenario = (s: PreviewScenario) => {
    setActiveScenarioId(s.id);
    setOverrides((prev) => ({ ...prev, ...s.values }));
    toast.message(`Cenário aplicado: ${s.label}`);
  };

  const clearScenario = () => {
    setActiveScenarioId(null);
    setOverrides({});
  };

  if (loading) return <div className="flex items-center justify-center h-96"><Loader2 className="h-8 w-8 animate-spin" /></div>;
  if (!template) return <div className="p-8">Template não encontrado.</div>;

  const previewHtml = `<!doctype html><html><head><meta charset="utf-8">
    <base target="_blank">
    <style>
    body{font-family:Inter,Arial,sans-serif;color:#111827;margin:0;background:#f3f4f6}
    .shell{max-width:640px;margin:16px auto;background:#fff;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden}
    .subject{padding:12px 16px;border-bottom:1px solid #e5e7eb;background:#f9fafb;font-size:13px;color:#374151}
    a{cursor:pointer}
  </style></head><body>
    <div class="shell">
      <div class="subject"><b>Assunto:</b> ${rendered?.subject || "(sem assunto)"}</div>
      ${rendered?.body || ""}
    </div></body></html>`;

  return (
    <div className="container max-w-6xl px-3 sm:px-6 py-4 sm:py-8 space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <Button variant="ghost" size="sm" onClick={() => navigate("/admin/notification-templates")}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Voltar
        </Button>
        <h1 className="text-xl font-bold flex-1">Pré-visualização — {template.display_name}</h1>
        <BulkTemplateAudit sampleValues={sampleValues} />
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
              <div className="flex items-center justify-between">
                <Label className="text-xs flex items-center gap-1">
                  <Sparkles className="h-3 w-3" /> Cenários de exemplo
                </Label>
                {activeScenarioId && (
                  <button type="button" onClick={clearScenario} className="text-[11px] text-muted-foreground hover:underline">
                    limpar
                  </button>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Aplique um conjunto de valores coerentes com um evento/status do chamado.
              </p>
              <div className="flex flex-col gap-1">
                {scenariosForEvent(template.event_key).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => applyScenario(s)}
                    className={`text-left text-xs p-2 rounded-md border transition-colors ${
                      activeScenarioId === s.id ? "bg-primary/10 border-primary/40" : "hover:bg-muted"
                    }`}
                  >
                    <div className="font-medium">{s.label}</div>
                    <div className="text-[11px] text-muted-foreground">{s.description}</div>
                  </button>
                ))}
              </div>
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
              <iframe sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={previewHtml}
                className="w-full min-h-[420px] border rounded-md bg-white" title="Preview" />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Auditoria de links (simulação, sem gravar)</CardTitle>
              <CardDescription>Extrai todos os links do template já renderizado com os dados atuais e verifica se apontam para rotas reais do sistema. Clique para abrir cada um em nova aba.</CardDescription>
            </CardHeader>
            <CardContent>
              <TemplateLinkAudit html={rendered?.body || ""} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Enviar notificação de teste</CardTitle>
              <CardDescription>O envio é enfileirado e processado em segundo plano. Acompanhe o status na fila abaixo.</CardDescription>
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
                <Button onClick={sendTest}>
                  <Send className="h-4 w-4 mr-2" />
                  Enviar teste (em fila)
                </Button>
                <Button variant="secondary" onClick={runDryRunTest} title="Não envia e-mail nem grava dados — valida rotas e abre cada link em nova aba">
                  <FlaskConical className="h-4 w-4 mr-2" />
                  Testar envio (sem gravar)
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                “Testar envio (sem gravar)” valida cada link contra as rotas reais do sistema
                e abre-os em nova aba — sem enviar e-mail nem gravar dados.
              </p>
            </CardContent>
          </Card>

          <NotificationSendQueuePanel filterTemplateId={template.id} />
        </div>
      </div>
    </div>
  );
}
