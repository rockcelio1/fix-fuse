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
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Loader2, RotateCcw, Save, Mail, Bell, Plus, Trash2, Eye, Pencil, ExternalLink, History, AlertTriangle, Copy, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { findUnknownVariables, validateHtml } from "@/lib/notification-template-render";
import { NotificationSendQueuePanel } from "@/components/admin/NotificationSendQueuePanel";
import { NotificationTemplateAISuggestions } from "@/components/admin/NotificationTemplateAISuggestions";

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

/**
 * Catálogo central de variáveis disponíveis em qualquer template.
 * Centralizar aqui facilita manutenção e descoberta pelo usuário.
 */
const AVAILABLE_VARIABLES: { key: string; description: string; sample: string }[] = [
  { key: "ticket_id", description: "ID interno do chamado", sample: "00000000-0000-0000-0000-000000000000" },
  { key: "ticket_number", description: "Número visível do chamado", sample: "12345" },
  { key: "ticket_title", description: "Título do chamado", sample: "Exemplo de chamado" },
  { key: "title", description: "Alias para título", sample: "Exemplo de chamado" },
  { key: "ticket_url", description: "Link direto para o chamado", sample: "https://chamado.facom.com.br/tickets/12345" },
  { key: "ticket_status", description: "Status atual", sample: "Em andamento" },
  { key: "ticket_priority", description: "Prioridade", sample: "Alta" },
  { key: "ticket_urgency", description: "Urgência classificada", sample: "Média" },
  { key: "ticket_category", description: "Categoria", sample: "Suporte TI" },
  { key: "ticket_subcategory", description: "Subcategoria", sample: "Acesso" },
  { key: "ticket_description", description: "Descrição/relato", sample: "Não consigo acessar o sistema." },
  { key: "ticket_created_at", description: "Data de abertura", sample: "19/06/2026 09:00" },
  { key: "ticket_updated_at", description: "Última atualização", sample: "19/06/2026 10:15" },
  { key: "ticket_closed_at", description: "Data de fechamento", sample: "19/06/2026 17:00" },
  { key: "sla_due_at", description: "Prazo do SLA", sample: "20/06/2026 09:00" },
  { key: "sla_status", description: "Situação do SLA", sample: "Dentro do prazo" },
  { key: "user_name", description: "Nome do solicitante", sample: "João da Silva" },
  { key: "user_email", description: "E-mail do solicitante", sample: "joao@facom.com.br" },
  { key: "user_department", description: "Setor do solicitante", sample: "Administrativo" },
  { key: "user_location", description: "Localização do solicitante", sample: "Sala 12 / Bloco A" },
  { key: "technician_name", description: "Nome do técnico", sample: "Maria Técnica" },
  { key: "tech_name", description: "Alias para nome do técnico", sample: "Maria Técnica" },
  { key: "technician_email", description: "E-mail do técnico", sample: "maria@facom.com.br" },
  { key: "author", description: "Autor do comentário/ação", sample: "Carlos Atendente" },
  { key: "comment_text", description: "Conteúdo do comentário", sample: "Atualização: aguardando peça." },
  { key: "closure_reason", description: "Motivo do fechamento", sample: "Resolvido pelo técnico" },
  { key: "resolution_text", description: "Descrição da resolução", sample: "Cabo substituído." },
  { key: "duration", description: "Tempo total até fechamento", sample: "2h 30min" },
  { key: "evaluation_url", description: "Link para avaliar o atendimento", sample: "https://chamado.facom.com.br/tickets/12345/avaliar" },
  { key: "rating", description: "Nota recebida", sample: "5" },
  { key: "system_name", description: "Nome do sistema", sample: "Chamados FACOM" },
  { key: "support_email", description: "E-mail de suporte", sample: "suporte@facom.com.br" },
  { key: "current_date", description: "Data atual", sample: "19/06/2026" },
];

const SAMPLE_VALUES: Record<string, string> = Object.fromEntries(
  AVAILABLE_VARIABLES.map((v) => [v.key, v.sample]),
);

const DEFAULT_BODY = `<div style="padding:24px;font-family:Inter,Arial,sans-serif;color:#111827">
  <h2 style="margin:0 0 12px">Novo evento do sistema</h2>
  <p>Olá {{user_name}},</p>
  <p>Chamado <strong>#{{ticket_number}}</strong> — {{ticket_title}}</p>
  <p style="margin-top:16px">
    <a href="{{ticket_url}}" style="background:#2563eb;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Abrir chamado</a>
  </p>
</div>`;

export default function NotificationTemplatesPage() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [aiMode, setAiMode] = useState<"new" | "improve" | null>(null);
  const [audit, setAudit] = useState<any[]>([]);
  const [newTpl, setNewTpl] = useState({ event_key: "", display_name: "", subject: "" });
  // Snapshot do template selecionado antes de entrar em edição, usado para diff/auditoria.
  const [snapshot, setSnapshot] = useState<Template | null>(null);

  const selected = useMemo(
    () => templates.find((t) => t.id === selectedId) || null,
    [templates, selectedId],
  );

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("system_notification_templates" as any)
      .select("*")
      .order("display_name");
    if (error) toast.error("Erro ao carregar templates");
    const list = ((data as any[]) || []) as Template[];
    setTemplates(list);
    if (list.length && !selectedId) setSelectedId(list[0].id);
    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const update = (patch: Partial<Template>) => {
    if (!selected) return;
    setTemplates((prev) => prev.map((t) => (t.id === selected.id ? { ...t, ...patch } : t)));
  };

  const startEdit = () => {
    if (!selected) return;
    setSnapshot({ ...selected });
    setEditing(true);
  };

  const cancelEdit = () => {
    if (snapshot) {
      setTemplates((prev) => prev.map((t) => (t.id === snapshot.id ? snapshot : t)));
    }
    setEditing(false);
    setSnapshot(null);
  };

  const writeAudit = async (action: string, changedFields: string[] = [], extra: Record<string, any> = {}) => {
    if (!selected) return;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      await supabase.from("notification_template_audit_logs" as any).insert({
        template_id: selected.id,
        template_event_key: selected.event_key,
        action,
        changed_fields: changedFields,
        diff: extra.diff || {},
        actor_user_id: user?.id ?? null,
        actor_email: user?.email ?? null,
        metadata: extra.metadata || {},
      });
    } catch { /* nunca bloqueia a operação principal */ }
  };

  const save = async () => {
    if (!selected) return;
    // Validação: HTML válido + variáveis conhecidas
    const htmlCheck = validateHtml(selected.body_html);
    if (!htmlCheck.ok) return toast.error("HTML inválido", { description: htmlCheck.error });
    const unknown = findUnknownVariables(
      (selected.subject || "") + " " + (selected.body_html || ""),
      selected.variables || [],
    );
    if (unknown.length) {
      return toast.error("Variáveis desconhecidas", {
        description: `Não é possível salvar com: ${unknown.map((v) => `{{${v}}}`).join(", ")}. Remova ou adicione-as como variáveis ativas.`,
      });
    }

    setSaving(true);
    const { error } = await supabase
      .from("system_notification_templates" as any)
      .update({
        display_name: selected.display_name,
        subject: selected.subject,
        body_html: selected.body_html,
        channel: selected.channel,
        enabled: selected.enabled,
        variables: selected.variables,
      })
      .eq("id", selected.id);
    setSaving(false);
    if (error) return toast.error("Erro ao salvar", { description: error.message });

    // Diff em relação ao snapshot
    const changed: string[] = [];
    const diff: Record<string, { from: any; to: any }> = {};
    if (snapshot) {
      (["display_name","subject","body_html","channel","enabled","variables"] as const).forEach((f) => {
        const a = JSON.stringify((snapshot as any)[f]);
        const b = JSON.stringify((selected as any)[f]);
        if (a !== b) { changed.push(f); diff[f] = { from: (snapshot as any)[f], to: (selected as any)[f] }; }
      });
    }
    await writeAudit("updated", changed, { diff });
    setEditing(false);
    setSnapshot(null);
    toast.success("Template salvo");
  };

  const restoreDefault = () => {
    if (!selected) return;
    update({ subject: selected.default_subject, body_html: selected.default_body_html });
    toast.message("Padrão restaurado (lembre-se de salvar).");
  };

  const removeTemplate = async () => {
    if (!selected) return;
    if (!confirm(`Excluir template "${selected.display_name}"? Esta ação não pode ser desfeita.`)) return;
    const eventKey = selected.event_key;
    const tplId = selected.id;
    const { error } = await supabase
      .from("system_notification_templates" as any)
      .delete()
      .eq("id", tplId);
    if (error) return toast.error("Erro ao excluir", { description: error.message });
    try {
      const { data: { user } } = await supabase.auth.getUser();
      await supabase.from("notification_template_audit_logs" as any).insert({
        template_id: tplId, template_event_key: eventKey, action: "deleted",
        actor_user_id: user?.id ?? null, actor_email: user?.email ?? null,
      });
    } catch {}
    toast.success("Template excluído");
    setSelectedId(null);
    load();
  };

  const openAudit = async () => {
    if (!selected) return;
    setAuditOpen(true);
    const { data } = await supabase
      .from("notification_template_audit_logs" as any)
      .select("*")
      .eq("template_id", selected.id)
      .order("created_at", { ascending: false })
      .limit(100);
    setAudit((data as any[]) || []);
  };

  const createTemplate = async () => {
    const event_key = newTpl.event_key.trim().toLowerCase().replace(/\s+/g, "_");
    const display_name = newTpl.display_name.trim();
    const subject = newTpl.subject.trim() || display_name;
    if (!event_key || !display_name) return toast.error("Informe chave do evento e nome.");
    const payload = {
      event_key,
      display_name,
      channel: "both",
      subject,
      body_html: DEFAULT_BODY,
      default_subject: subject,
      default_body_html: DEFAULT_BODY,
      variables: ["ticket_number", "ticket_title", "user_name", "ticket_url"],
      enabled: true,
    };
    const { data, error } = await supabase
      .from("system_notification_templates" as any)
      .insert(payload)
      .select()
      .single();
    if (error) return toast.error("Erro ao criar", { description: error.message });
    toast.success("Template criado");
    try {
      const { data: { user } } = await supabase.auth.getUser();
      await supabase.from("notification_template_audit_logs" as any).insert({
        template_id: (data as any)?.id ?? null,
        template_event_key: event_key,
        action: "created",
        actor_user_id: user?.id ?? null,
        actor_email: user?.email ?? null,
        metadata: { display_name, subject },
      });
    } catch {}
    setCreateOpen(false);
    setNewTpl({ event_key: "", display_name: "", subject: "" });
    await load();
    if (data) setSelectedId((data as any).id);
  };

  /**
   * Duplica o template selecionado em uma nova entrada para edição,
   * preservando o original. Gera event_key e nome únicos com sufixo.
   */
  const duplicateTemplate = async () => {
    if (!selected) return;
    const baseKey = selected.event_key.replace(/_copy(_\d+)?$/, "");
    const existing = new Set(templates.map((t) => t.event_key));
    let newKey = `${baseKey}_copy`;
    let i = 2;
    while (existing.has(newKey)) newKey = `${baseKey}_copy_${i++}`;
    const payload = {
      event_key: newKey,
      display_name: `${selected.display_name} (cópia)`,
      channel: selected.channel,
      subject: selected.subject,
      body_html: selected.body_html,
      default_subject: selected.default_subject || selected.subject,
      default_body_html: selected.default_body_html || selected.body_html,
      variables: [...(selected.variables || [])],
      enabled: false, // a cópia começa desativada para evitar duplicidade de disparos
    };
    const { data, error } = await supabase
      .from("system_notification_templates" as any)
      .insert(payload)
      .select()
      .single();
    if (error) return toast.error("Erro ao duplicar", { description: error.message });
    toast.success("Template duplicado — edite a cópia sem afetar o original");
    try {
      const { data: { user } } = await supabase.auth.getUser();
      await supabase.from("notification_template_audit_logs" as any).insert({
        template_id: (data as any)?.id ?? null,
        template_event_key: newKey,
        action: "created",
        actor_user_id: user?.id ?? null,
        actor_email: user?.email ?? null,
        metadata: { duplicated_from: selected.id, duplicated_from_event_key: selected.event_key },
      });
    } catch {}
    await load();
    if (data) setSelectedId((data as any).id);
  };

  const toggleVariable = (key: string) => {
    if (!selected) return;
    const set = new Set(selected.variables || []);
    if (set.has(key)) set.delete(key); else set.add(key);
    update({ variables: Array.from(set) });
  };

  const previewHtml = useMemo(() => {
    if (!selected) return "";
    let subject = selected.subject || "";
    let body = selected.body_html || "";
    // Substitui todas as variáveis conhecidas + as declaradas no template.
    const keys = new Set<string>([
      ...Object.keys(SAMPLE_VALUES),
      ...(selected.variables || []),
    ]);
    keys.forEach((k) => {
      const v = SAMPLE_VALUES[k] ?? `[${k}]`;
      const re = new RegExp(`{{\\s*${k}\\s*}}`, "g");
      subject = subject.replace(re, v);
      body = body.replace(re, v);
    });
    return `<!doctype html><html><head><meta charset="utf-8"><style>
      body{font-family:Inter,Arial,sans-serif;color:#111827;margin:0;background:#f3f4f6}
      .shell{max-width:640px;margin:16px auto;background:#fff;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden}
      .subject{padding:12px 16px;border-bottom:1px solid #e5e7eb;background:#f9fafb;font-size:13px;color:#374151}
      .subject b{color:#111827}
    </style></head><body>
      <div class="shell">
        <div class="subject"><b>Assunto:</b> ${subject || "(sem assunto)"}</div>
        ${body}
      </div>
    </body></html>`;
  }, [selected]);

  if (loading) {
    return <div className="flex items-center justify-center h-96"><Loader2 className="h-8 w-8 animate-spin" /></div>;
  }

  return (
    <div className="container max-w-7xl px-3 sm:px-6 py-4 sm:py-8 space-y-4 sm:space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-bold">Configuração de Notificações do Sistema</h1>
          <p className="text-muted-foreground text-sm">
            Crie, edite e pré-visualize os templates de e-mail e notificações in-app. Variáveis são substituídas no envio.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
        <Button variant="outline" onClick={() => setAiMode("new")}>
          <Sparkles className="h-4 w-4 mr-2" /> Sugerir com IA
        </Button>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" /> Novo template</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Novo template de notificação</DialogTitle>
              <DialogDescription>Defina a chave do evento e o nome de exibição. O corpo poderá ser editado em seguida.</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Chave do evento</Label>
                <Input
                  placeholder="ex.: ticket_reopened"
                  value={newTpl.event_key}
                  onChange={(e) => setNewTpl({ ...newTpl, event_key: e.target.value })}
                />
              </div>
              <div>
                <Label>Nome de exibição</Label>
                <Input
                  placeholder="ex.: Chamado reaberto"
                  value={newTpl.display_name}
                  onChange={(e) => setNewTpl({ ...newTpl, display_name: e.target.value })}
                />
              </div>
              <div>
                <Label>Assunto padrão</Label>
                <Input
                  placeholder="ex.: Seu chamado #{{ticket_number}} foi reaberto"
                  value={newTpl.subject}
                  onChange={(e) => setNewTpl({ ...newTpl, subject: e.target.value })}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancelar</Button>
              <Button onClick={createTemplate}>Criar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        </div>
      </div>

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
            {templates.length === 0 && (
              <p className="text-sm text-muted-foreground p-3">Nenhum template ainda. Crie o primeiro.</p>
            )}
          </CardContent>
        </Card>

        {selected && (() => {
          const unknownVars = findUnknownVariables(
            (selected.subject || "") + " " + (selected.body_html || ""),
            selected.variables || [],
          );
          const ro = !editing;
          return (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="space-y-1 min-w-0 flex-1">
                  <Input
                    value={selected.display_name}
                    onChange={(e) => update({ display_name: e.target.value })}
                    className="font-semibold text-lg h-9"
                    disabled={ro}
                  />
                  <CardDescription><code>{selected.event_key}</code></CardDescription>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Switch checked={selected.enabled} onCheckedChange={(v) => update({ enabled: v })} disabled={ro} />
                  <Label className="text-xs">Ativo</Label>
                  {!editing ? (
                    <Button size="sm" onClick={startEdit}>
                      <Pencil className="h-4 w-4 mr-1" /> Editar
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" onClick={cancelEdit}>
                      Cancelar edição
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={duplicateTemplate} disabled={editing}>
                    <Copy className="h-4 w-4 mr-1" /> Duplicar
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setAiMode("improve")} disabled={editing}>
                    <Sparkles className="h-4 w-4 mr-1" /> Melhorar com IA
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <Link to={`/admin/notification-templates/${selected.id}/preview`}>
                      <ExternalLink className="h-4 w-4 mr-1" /> Tela de pré-visualização
                    </Link>
                  </Button>
                  <Button size="sm" variant="outline" onClick={openAudit}>
                    <History className="h-4 w-4 mr-1" /> Histórico
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {unknownVars.length > 0 && (
                <div className="p-3 border border-destructive/50 bg-destructive/10 text-destructive rounded-md text-sm flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                  <div>
                    Variáveis desconhecidas detectadas e que impedem o salvamento:&nbsp;
                    {unknownVars.map((v) => <code key={v} className="mx-1">{`{{${v}}}`}</code>)}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label>Canal</Label>
                  <Select value={selected.channel} onValueChange={(v) => update({ channel: v as any })} disabled={ro}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="both"><Mail className="h-3.5 w-3.5 inline mr-1" /><Bell className="h-3.5 w-3.5 inline mr-1" /> E-mail + In-app</SelectItem>
                      <SelectItem value="email"><Mail className="h-3.5 w-3.5 inline mr-1" /> Apenas e-mail</SelectItem>
                      <SelectItem value="in_app"><Bell className="h-3.5 w-3.5 inline mr-1" /> Apenas in-app</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Variáveis ativas neste template</Label>
                  <div className="flex flex-wrap gap-1 pt-2">
                    {(selected.variables || []).map((v) => (
                      <Badge
                        key={v}
                        variant="secondary"
                        className="cursor-pointer font-mono text-[11px]"
                        onClick={() => navigator.clipboard.writeText(`{{${v}}}`)}
                        title="Clique para copiar"
                      >
                        {`{{${v}}}`}
                      </Badge>
                    ))}
                    {(!selected.variables || selected.variables.length === 0) && (
                      <span className="text-xs text-muted-foreground">Nenhuma. Adicione abaixo.</span>
                    )}
                  </div>
                </div>
              </div>

              <details className="border rounded-md p-3 bg-muted/30">
                <summary className="cursor-pointer text-sm font-medium">
                  Catálogo de variáveis disponíveis ({AVAILABLE_VARIABLES.length})
                </summary>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-3">
                  {AVAILABLE_VARIABLES.map((v) => {
                    const active = (selected.variables || []).includes(v.key);
                    return (
                      <button
                        key={v.key}
                        type="button"
                        disabled={ro}
                        onClick={() => toggleVariable(v.key)}
                        className={`text-left p-2 rounded-md border text-xs transition-colors ${
                          active ? "bg-primary/10 border-primary/40" : "bg-background hover:bg-muted"
                        } ${ro ? "opacity-60 cursor-not-allowed" : ""}`}
                      >
                        <code className="font-mono text-[11px]">{`{{${v.key}}}`}</code>
                        <div className="text-muted-foreground">{v.description}</div>
                      </button>
                    );
                  })}
                </div>
              </details>

              <div>
                <Label>Assunto</Label>
                <Input value={selected.subject} onChange={(e) => update({ subject: e.target.value })} disabled={ro} />
              </div>

              <Tabs defaultValue="preview">
                <TabsList>
                  <TabsTrigger value="preview"><Eye className="h-3.5 w-3.5 mr-1" /> Pré-visualização</TabsTrigger>
                  <TabsTrigger value="html">HTML</TabsTrigger>
                </TabsList>
                <TabsContent value="preview">
                  <iframe
                    sandbox=""
                    srcDoc={previewHtml}
                    className="w-full max-w-full min-h-[clamp(260px,55vh,560px)] border rounded-md bg-white"
                    title="Pré-visualização do template"
                  />
                </TabsContent>
                <TabsContent value="html">
                  <Textarea
                    value={selected.body_html}
                    onChange={(e) => update({ body_html: e.target.value })}
                    className="font-mono text-xs w-full max-w-full min-h-[clamp(220px,40vh,420px)]"
                    disabled={ro}
                  />
                </TabsContent>
              </Tabs>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
                <Button variant="destructive" onClick={removeTemplate} disabled={editing}>
                  <Trash2 className="h-4 w-4 mr-2" /> Excluir
                </Button>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={restoreDefault} disabled={ro}>
                    <RotateCcw className="h-4 w-4 mr-2" /> Restaurar padrão
                  </Button>
                  <Button onClick={save} disabled={saving || ro || unknownVars.length > 0}>
                    {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                    Salvar alterações
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
          );
        })()}
      </div>

      <NotificationSendQueuePanel />

      <NotificationTemplateAISuggestions
        open={aiMode !== null}
        onOpenChange={(o) => !o && setAiMode(null)}
        mode={aiMode ?? "new"}
        current={aiMode === "improve" ? selected : null}
        onSaved={() => { setAiMode(null); load(); }}
      />

      <Dialog open={auditOpen} onOpenChange={setAuditOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Histórico de alterações</DialogTitle>
            <DialogDescription>Auditoria de quem alterou o template, quando e o que mudou.</DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-auto space-y-2">
            {audit.length === 0 && <p className="text-sm text-muted-foreground">Nenhum registro ainda.</p>}
            {audit.map((row) => (
              <div key={row.id} className="border rounded-md p-3 text-xs">
                <div className="flex justify-between gap-2 flex-wrap">
                  <span><Badge variant="outline" className="mr-2">{row.action}</Badge>
                    <strong>{row.actor_email || "—"}</strong></span>
                  <span className="text-muted-foreground">{new Date(row.created_at).toLocaleString("pt-BR")}</span>
                </div>
                {row.changed_fields?.length > 0 && (
                  <div className="mt-1">Campos: {row.changed_fields.join(", ")}</div>
                )}
                {row.diff && Object.keys(row.diff).length > 0 && (
                  <pre className="mt-1 bg-muted/40 p-2 rounded overflow-auto text-[10px]">{JSON.stringify(row.diff, null, 2)}</pre>
                )}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
