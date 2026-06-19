/**
 * Diálogo com sugestões de templates geradas por IA.
 *
 * Modos:
 *   - "new":     descrever evento → IA propõe 2-3 templates novos.
 *   - "improve": IA propõe melhorias para o template selecionado.
 *
 * Cada sugestão pode ser pré-visualizada num iframe e salva (insert no caso
 * de novos, update no caso de melhoria do template atual).
 */
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Loader2, Sparkles, Eye, Save, AlertTriangle } from "lucide-react";
import { extractVariables, validateHtml, findUnknownVariables } from "@/lib/notification-template-render";

export interface AISuggestion {
  event_key: string;
  display_name: string;
  subject: string;
  body_html: string;
  variables: string[];
  rationale?: string;
  writing_tips?: string[];
  style_label?: string;
}

interface CurrentTemplate {
  id: string;
  event_key: string;
  display_name: string;
  subject: string;
  body_html: string;
  variables: string[];
}

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  mode: "new" | "improve";
  current?: CurrentTemplate | null;
  onSaved?: (templateId?: string) => void;
}

export function NotificationTemplateAISuggestions({ open, onOpenChange, mode, current, onSaved }: Props) {
  const [prompt, setPrompt] = useState("");
  const [withAnimations, setWithAnimations] = useState(false);
  const [count, setCount] = useState(4);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<AISuggestion[]>([]);
  const [previewIdx, setPreviewIdx] = useState<number | null>(null);
  const [savingIdx, setSavingIdx] = useState<number | null>(null);

  const generate = async () => {
    setLoading(true); setSuggestions([]); setPreviewIdx(null);
    try {
      const payload: any = { mode, withAnimations, count };
      if (mode === "new") payload.prompt = prompt;
      if (mode === "improve" && current) payload.current = {
        event_key: current.event_key, display_name: current.display_name,
        subject: current.subject, body_html: current.body_html, variables: current.variables,
      };
      const { data, error } = await supabase.functions.invoke("notification-template-ai", { body: payload });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      const list = ((data as any)?.suggestions || []) as AISuggestion[];
      if (list.length === 0) toast.message("A IA não retornou sugestões. Tente refinar a descrição.");
      setSuggestions(list);
    } catch (e: any) {
      toast.error("Falha ao gerar sugestões", { description: e?.message });
    } finally {
      setLoading(false);
    }
  };

  const save = async (idx: number) => {
    const s = suggestions[idx];
    const htmlCheck = validateHtml(s.body_html);
    if (!htmlCheck.ok) return toast.error("HTML inválido", { description: htmlCheck.error });
    const unknown = findUnknownVariables(s.subject + " " + s.body_html, s.variables || []);
    if (unknown.length) {
      return toast.error("Variáveis desconhecidas", {
        description: `Remova/ajuste: ${unknown.map((v) => `{{${v}}}`).join(", ")}`,
      });
    }

    setSavingIdx(idx);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (mode === "improve" && current) {
        const { error } = await supabase
          .from("system_notification_templates" as any)
          .update({
            subject: s.subject,
            body_html: s.body_html,
            variables: Array.from(new Set([...(s.variables || []), ...extractVariables(s.body_html)])),
          })
          .eq("id", current.id);
        if (error) throw error;
        await supabase.from("notification_template_audit_logs" as any).insert({
          template_id: current.id, template_event_key: current.event_key,
          action: "updated", changed_fields: ["subject", "body_html"],
          actor_user_id: user?.id ?? null, actor_email: user?.email ?? null,
          metadata: { source: "ai_suggestion", rationale: s.rationale, with_animations: withAnimations },
        });
        toast.success("Template atualizado com sugestão da IA");
        onSaved?.(current.id);
      } else {
        const baseKey = s.event_key?.trim().toLowerCase().replace(/\s+/g, "_") || `ai_event_${Date.now()}`;
        const payload = {
          event_key: baseKey,
          display_name: s.display_name || baseKey,
          channel: "both",
          subject: s.subject,
          body_html: s.body_html,
          default_subject: s.subject,
          default_body_html: s.body_html,
          variables: Array.from(new Set([...(s.variables || []), ...extractVariables(s.body_html)])),
          enabled: false, // novas sugestões começam desativadas
        };
        const { data, error } = await supabase
          .from("system_notification_templates" as any)
          .insert(payload).select().single();
        if (error) throw error;
        await supabase.from("notification_template_audit_logs" as any).insert({
          template_id: (data as any)?.id ?? null, template_event_key: baseKey,
          action: "created",
          actor_user_id: user?.id ?? null, actor_email: user?.email ?? null,
          metadata: { source: "ai_suggestion", rationale: s.rationale, with_animations: withAnimations },
        });
        toast.success("Novo template criado a partir da sugestão");
        onSaved?.((data as any)?.id);
      }
      onOpenChange(false);
    } catch (e: any) {
      toast.error("Falha ao salvar", { description: e?.message });
    } finally {
      setSavingIdx(null);
    }
  };

  const renderPreviewHtml = (s: AISuggestion) =>
    `<!doctype html><html><head><meta charset="utf-8"><style>
      body{font-family:Inter,Arial,sans-serif;color:#111827;margin:0;background:#f3f4f6}
      .shell{max-width:640px;margin:16px auto;background:#fff;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden}
      .subject{padding:12px 16px;border-bottom:1px solid #e5e7eb;background:#f9fafb;font-size:13px;color:#374151}
    </style></head><body>
      <div class="shell">
        <div class="subject"><b>Assunto:</b> ${s.subject || "(sem assunto)"}</div>
        ${s.body_html || ""}
      </div></body></html>`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4" />
            {mode === "new" ? "Sugerir novos templates com IA" : "Sugerir melhorias com IA"}
          </DialogTitle>
          <DialogDescription>
            {mode === "new"
              ? "Descreva o evento; a IA propõe alternativas bem elaboradas. Pré-visualize antes de salvar."
              : "A IA propõe melhorias mantendo o mesmo evento. Pré-visualize cada variação antes de aplicar."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {mode === "new" && (
            <div>
              <Label>Descrição do evento</Label>
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ex.: Chamado de incidente crítico aberto fora do horário comercial, com aviso de plantão."
                className="min-h-[80px]"
              />
            </div>
          )}
          {mode === "improve" && current && (
            <div className="text-xs text-muted-foreground border rounded-md p-2 bg-muted/30">
              Sugestões baseadas no template <strong>{current.display_name}</strong> (<code>{current.event_key}</code>).
            </div>
          )}

          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <Switch checked={withAnimations} onCheckedChange={setWithAnimations} id="anim" />
              <Label htmlFor="anim" className="text-sm">Animações profissionais (CSS inline)</Label>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="count" className="text-sm">Modelos:</Label>
              <select
                id="count"
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              >
                {[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <Button onClick={generate} disabled={loading || (mode === "new" && !prompt.trim())}>
              {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Sparkles className="h-4 w-4 mr-2" />}
              Gerar sugestões (paleta FACOM)
            </Button>
          </div>

          {suggestions.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 max-h-[55vh] overflow-auto pr-1">
              {suggestions.map((s, i) => {
                const html = validateHtml(s.body_html);
                const unknown = findUnknownVariables(s.subject + " " + s.body_html, s.variables || []);
                const invalid = !html.ok || unknown.length > 0;
                return (
                  <div key={i} className="border rounded-md p-3 space-y-2 bg-card">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm truncate">{s.display_name}</div>
                        <code className="text-[11px] text-muted-foreground">{s.event_key}</code>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <Badge variant="outline" className="text-[10px]">Sugestão #{i + 1}</Badge>
                        {s.style_label && <Badge className="text-[10px] bg-[#E97524] hover:bg-[#E97524] text-white">{s.style_label}</Badge>}
                      </div>
                    </div>
                    <div className="text-xs"><strong>Assunto:</strong> {s.subject}</div>
                    {s.rationale && <p className="text-xs text-muted-foreground italic">"{s.rationale}"</p>}
                    {!!s.writing_tips?.length && (
                      <div className="text-xs bg-muted/40 rounded p-2 space-y-0.5">
                        <div className="font-medium">Dicas de escrita da IA:</div>
                        <ul className="list-disc pl-4">
                          {s.writing_tips.map((t, k) => <li key={k}>{t}</li>)}
                        </ul>
                      </div>
                    )}
                    {invalid && (
                      <div className="text-xs text-destructive flex items-start gap-1">
                        <AlertTriangle className="h-3 w-3 mt-0.5 shrink-0" />
                        <span>{!html.ok ? html.error : `Variáveis desconhecidas: ${unknown.join(", ")}`}</span>
                      </div>
                    )}
                    {previewIdx === i && (
                      <iframe
                        sandbox=""
                        srcDoc={renderPreviewHtml(s)}
                        className="w-full min-h-[280px] border rounded bg-white"
                        title={`Pré-visualização sugestão ${i + 1}`}
                      />
                    )}
                    <div className="flex gap-2 justify-end">
                      <Button size="sm" variant="outline" onClick={() => setPreviewIdx(previewIdx === i ? null : i)}>
                        <Eye className="h-3.5 w-3.5 mr-1" />
                        {previewIdx === i ? "Ocultar" : "Pré-visualizar"}
                      </Button>
                      <Button size="sm" onClick={() => save(i)} disabled={savingIdx === i || invalid}>
                        {savingIdx === i ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Save className="h-3.5 w-3.5 mr-1" />}
                        {mode === "improve" ? "Aplicar e salvar" : "Salvar como novo"}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
