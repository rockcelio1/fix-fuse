import { useState, useRef, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";
import { toast } from "sonner";
import { AlertTriangle, Upload, X, Loader2, ImageIcon, Info } from "lucide-react";

const REPORT_TYPES = [
  { value: "erro_sistema", label: "Erro no sistema" },
  { value: "problema_acesso", label: "Problema de acesso" },
  { value: "lentidao", label: "Lentidão" },
  { value: "tela_quebrada", label: "Tela quebrada" },
  { value: "botao_nao_funciona", label: "Botão não funciona" },
  { value: "dados_incorretos", label: "Dados incorretos" },
  { value: "sugestao_melhoria", label: "Sugestão de melhoria" },
  { value: "outro", label: "Outro" },
];

const PRIORITIES = [
  { value: "baixa", label: "Baixa" },
  { value: "media", label: "Média" },
  { value: "alta", label: "Alta" },
  { value: "critica", label: "Crítica" },
];

const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
const MAX_SIZE = 5 * 1024 * 1024;
const MAX_FILES = 3;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function detectBrowser() {
  const ua = navigator.userAgent;
  if (ua.includes("Edg/")) return "Edge";
  if (ua.includes("Chrome/")) return "Chrome";
  if (ua.includes("Firefox/")) return "Firefox";
  if (ua.includes("Safari/")) return "Safari";
  return "Desconhecido";
}

function detectOS() {
  const ua = navigator.userAgent;
  if (ua.includes("Windows")) return "Windows";
  if (ua.includes("Mac OS")) return "macOS";
  if (ua.includes("Android")) return "Android";
  if (ua.includes("iPhone") || ua.includes("iPad")) return "iOS";
  if (ua.includes("Linux")) return "Linux";
  return "Desconhecido";
}

function detectDevice() {
  return /Mobi|Android/i.test(navigator.userAgent) ? "Mobile" : "Desktop";
}

export function IssueReportModal({ open, onOpenChange }: Props) {
  const { user, role } = useCurrentUser();
  const location = useLocation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reportType, setReportType] = useState("erro_sistema");
  const [priority, setPriority] = useState("media");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);

  const wordCount = useMemo(
    () => description.trim().split(/\s+/).filter(Boolean).length,
    [description]
  );
  const titleValid = title.trim().length >= 5 && title.trim().length <= 120;
  const descValid = wordCount >= 10 && description.length <= 3000;
  const canSubmit = titleValid && descValid && !submitting && !!user?.id;

  const reset = () => {
    setReportType("erro_sistema");
    setPriority("media");
    setTitle("");
    setDescription("");
    setFiles([]);
  };

  const addFiles = (incoming: FileList | File[]) => {
    const list = Array.from(incoming);
    const next = [...files];
    for (const f of list) {
      if (next.length >= MAX_FILES) {
        toast.error("Você pode anexar no máximo 3 prints.");
        break;
      }
      if (!ACCEPTED_TYPES.includes(f.type)) {
        toast.error(`Formato inválido (${f.name}). Use PNG, JPG, JPEG ou WEBP.`);
        continue;
      }
      if (f.size > MAX_SIZE) {
        toast.error(`O arquivo "${f.name}" excede o limite de 5 MB.`);
        continue;
      }
      next.push(f);
    }
    setFiles(next);
  };

  const removeFile = (idx: number) => {
    setFiles(files.filter((_, i) => i !== idx));
  };

  const handleSubmit = async () => {
    if (!canSubmit || !user) return;
    setSubmitting(true);
    try {
      const ctx = {
        reporter_user_id: user.id,
        reporter_name: user.full_name || user.email || null,
        reporter_email: user.email || null,
        reporter_role: role || null,
        report_type: reportType,
        title: title.trim(),
        description: description.trim(),
        priority: priority as "baixa" | "media" | "alta" | "critica",
        status: "novo" as const,
        current_route: location.pathname,
        current_url: window.location.href,
        screen_name: document.title,
        browser: detectBrowser(),
        device: detectDevice(),
        operating_system: detectOS(),
        screen_resolution: `${window.screen.width}x${window.screen.height}`,
        app_version: (import.meta as any).env?.VITE_APP_VERSION || "1.0.0",
      };

      const { data: report, error: insertErr } = await supabase
        .from("system_issue_reports")
        .insert(ctx)
        .select("id")
        .single();

      if (insertErr || !report) throw insertErr || new Error("Falha ao criar relato");

      // Upload anexos
      const uploadedAttachments: any[] = [];
      for (const f of files) {
        const ext = f.name.split(".").pop() || "png";
        const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const path = `${user.id}/${report.id}/${safeName}`;
        const { error: upErr } = await supabase.storage
          .from("issue-reports")
          .upload(path, f, { contentType: f.type, upsert: false });
        if (upErr) {
          console.error("Upload error", upErr);
          toast.error(`Falha ao enviar "${f.name}".`);
          continue;
        }
        uploadedAttachments.push({
          report_id: report.id,
          file_name: f.name,
          file_path: path,
          mime_type: f.type,
          file_size: f.size,
          uploaded_by: user.id,
        });
      }

      if (uploadedAttachments.length) {
        await supabase.from("system_issue_report_attachments").insert(uploadedAttachments);
      }

      // Histórico
      await supabase.from("system_issue_report_history").insert({
        report_id: report.id,
        event_type: "report_created",
        description: `Relato criado por ${ctx.reporter_name ?? "usuário"}`,
        new_value: "novo",
        created_by: user.id,
      });

      // Log do sistema (best-effort)
      try {
        await supabase.from("system_logs").insert({
          module: "issue_reports",
          event_type: "issue_report_created",
          severity: "info",
          status: "success",
          description: `Relato "${ctx.title}" enviado por ${ctx.reporter_email}`,
          user_id: user.id,
          user_email: ctx.reporter_email,
          payload: { report_id: report.id, type: reportType, priority, route: location.pathname },
        });
      } catch (_) { /* ignore */ }

      // Notificações para administradores
      try {
        const { data: admins } = await supabase
          .from("user_roles")
          .select("user_id")
          .eq("role", "administrador");
        if (admins?.length) {
          await supabase.from("in_app_notifications").insert(
            admins.map((a: any) => ({
              user_id: a.user_id,
              title: "Novo relatório de erro recebido",
              content: `${ctx.reporter_name ?? "Usuário"} enviou um relato: ${ctx.title}`,
              related_id: report.id,
            }))
          );
        }
      } catch (e) {
        console.warn("Falha ao notificar admins", e);
      }

      // Enviar e-mail de relato de problema via appEmailService
      import("@/services/appEmailService").then(({ appEmailService }) => {
        appEmailService.send({
          to: "cpd@facom.com.br",
          subject: `[Relato Erro] ${ctx.title}`,
          templateName: "issue-report",
          payload: {
            title: ctx.title,
            description: ctx.description,
            reporter: ctx.reporter_name || ctx.reporter_email,
            priority: ctx.priority,
            route: ctx.current_route
          }
        }).catch(err => console.error("Falha ao enviar e-mail de relato:", err));
      });


      toast.success("Obrigado por contribuir com o bom funcionamento do sistema.", {
        description: "Seu relato foi enviado para a equipe responsável e será analisado o mais breve possível.",
      });
      reset();
      onOpenChange(false);
    } catch (e: any) {
      console.error(e);
      toast.error("Não foi possível enviar o relato.", { description: e.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!submitting) onOpenChange(v); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-500" />
            Relatar problema ou sugerir melhoria
          </DialogTitle>
          <DialogDescription>
            Descreva o que aconteceu ou indique uma sugestão para melhorar o sistema.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <Alert className="bg-primary/5 border-primary/20">
            <Info className="h-4 w-4" />
            <AlertDescription className="text-xs">
              Quanto mais detalhes você informar, mais rápido conseguiremos analisar.
            </AlertDescription>
          </Alert>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Tipo do relato *</Label>
              <Select value={reportType} onValueChange={setReportType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {REPORT_TYPES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Prioridade percebida *</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Título curto *</Label>
            <Input
              value={title}
              onChange={e => setTitle(e.target.value.slice(0, 120))}
              placeholder="Exemplo: Botão Novo Chamado não abre"
              maxLength={120}
            />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Mínimo 5, máximo 120 caracteres.</span>
              <span>{title.length}/120</span>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Descrição detalhada *</Label>
            <Textarea
              value={description}
              onChange={e => setDescription(e.target.value.slice(0, 3000))}
              placeholder="Explique o que aconteceu, em qual tela ocorreu e o que você esperava que o sistema fizesse."
              rows={6}
              maxLength={3000}
            />
            <div className="flex justify-between items-center text-xs">
              <span className={wordCount >= 10 ? "text-green-600" : "text-amber-600"}>
                {wordCount} de 10 palavras mínimas
              </span>
              <span className="text-muted-foreground">{description.length}/3000</span>
            </div>
            {wordCount < 10 && (
              <p className="text-xs text-muted-foreground">
                Descreva o problema com pelo menos 10 palavras para ajudar na análise.
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <ImageIcon className="h-4 w-4" /> Anexar prints da tela
            </Label>
            <p className="text-xs text-muted-foreground">
              Adicione até 3 prints da tela para facilitar a análise. Você pode anexar até 3 imagens com no máximo 5 MB cada (PNG, JPG, JPEG ou WEBP).
            </p>
            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                addFiles(e.dataTransfer.files);
              }}
              className={`border-2 border-dashed rounded-lg p-4 text-center transition-colors ${dragging ? "border-primary bg-primary/5" : "border-muted"}`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_TYPES.join(",")}
                multiple
                hidden
                onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.currentTarget.value = ""; }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={files.length >= MAX_FILES}
              >
                <Upload className="h-4 w-4 mr-1" /> Adicionar print
              </Button>
              <p className="text-xs text-muted-foreground mt-2">ou arraste arquivos aqui</p>
            </div>

            {files.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2">
                {files.map((f, i) => {
                  const url = URL.createObjectURL(f);
                  return (
                    <div key={i} className="relative border rounded-lg p-2 bg-muted/30">
                      <img src={url} alt={f.name} className="w-full h-20 object-cover rounded" />
                      <p className="text-[10px] truncate mt-1" title={f.name}>{f.name}</p>
                      <p className="text-[10px] text-muted-foreground">{(f.size / 1024).toFixed(0)} KB</p>
                      <button
                        type="button"
                        onClick={() => removeFile(i)}
                        className="absolute top-1 right-1 bg-destructive text-destructive-foreground rounded-full p-0.5 hover:opacity-80"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2 sticky bottom-0 bg-background pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancelar
          </Button>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <Button onClick={handleSubmit} disabled={!canSubmit}>
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
                    Enviar relatório
                  </Button>
                </span>
              </TooltipTrigger>
              {!canSubmit && !submitting && (
                <TooltipContent>
                  {!titleValid ? "Título deve ter ao menos 5 caracteres." : "Descrição precisa de ao menos 10 palavras."}
                </TooltipContent>
              )}
            </Tooltip>
          </TooltipProvider>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default IssueReportModal;
