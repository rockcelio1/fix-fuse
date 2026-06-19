import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertTriangle,
  Bell,
  ExternalLink,
  Eye,
  Loader2,
  PlayCircle,

  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { toast } from "sonner";

interface SystemAlert {
  id: string;
  alert_key: string;
  title: string;
  description: string | null;
  link: string | null;
  video_url: string | null;
  enabled: boolean;
  max_views: number;
  display_seconds: number;
  show_on_login: boolean;
  updated_at: string;
}


interface AlertViewRow {
  user_id: string;
  alert_key: string;
  view_count: number;
  last_viewed_at: string | null;
}

interface AuditRow {
  id: string;
  user_id: string | null;
  alert_key: string;
  action: string;
  created_at: string;
}

const PAGE_SIZE = 25;

export default function AlertasSistemaPage() {
  const { role } = useCurrentUser();
  const isAdmin = role === "administrador";
  const [alerts, setAlerts] = useState<SystemAlert[]>([]);
  const [views, setViews] = useState<AlertViewRow[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [userNames, setUserNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);

  // Editor / criação
  type EditorState = {
    open: boolean;
    mode: "create" | "edit";
    id: string | null;
    alert_key: string;
    title: string;
    description: string;
    link: string;
    video_url: string;
    enabled: boolean;
    show_on_login: boolean;
    max_views: number;
    display_seconds: number;
  };
  const emptyEditor: EditorState = {
    open: false,
    mode: "create",
    id: null,
    alert_key: "",
    title: "",
    description: "",
    link: "",
    video_url: "",
    enabled: true,
    show_on_login: true,
    max_views: 3,
    display_seconds: 10,
  };

  const [editor, setEditor] = useState<EditorState>(emptyEditor);
  const [editorSaving, setEditorSaving] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [previewAlert, setPreviewAlert] = useState<SystemAlert | null>(null);


  // Filters
  const [filterAlertKey, setFilterAlertKey] = useState<string>("all");
  const [filterFrom, setFilterFrom] = useState<string>("");
  const [filterTo, setFilterTo] = useState<string>("");
  const [page, setPage] = useState(0);

  const loadAlerts = async () => {
    const { data: a, error: e1 } = await (supabase as any)
      .from("system_alerts")
      .select("*")
      .order("title");
    if (e1) throw e1;
    setAlerts((a ?? []) as SystemAlert[]);
  };

  const loadHistory = async () => {
    let viewsQ = (supabase as any)
      .from("user_alert_views")
      .select("user_id, alert_key, view_count, last_viewed_at")
      .order("last_viewed_at", { ascending: false })
      .limit(500);
    if (filterAlertKey !== "all") viewsQ = viewsQ.eq("alert_key", filterAlertKey);
    if (filterFrom) viewsQ = viewsQ.gte("last_viewed_at", filterFrom);
    if (filterTo) viewsQ = viewsQ.lte("last_viewed_at", filterTo);
    const { data: v } = await viewsQ;
    setViews((v ?? []) as AlertViewRow[]);

    let auditQ = (supabase as any)
      .from("user_alert_audit_log")
      .select("id, user_id, alert_key, action, created_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
    if (filterAlertKey !== "all") auditQ = auditQ.eq("alert_key", filterAlertKey);
    if (filterFrom) auditQ = auditQ.gte("created_at", filterFrom);
    if (filterTo) auditQ = auditQ.lte("created_at", filterTo);
    const { data: au, count } = await auditQ;
    setAudit((au ?? []) as AuditRow[]);
    setAuditTotal(count ?? 0);

    // Resolve user_id -> full_name for display in both tables
    const ids = Array.from(
      new Set<string>(
        [
          ...((v ?? []) as AlertViewRow[]).map((x) => x.user_id),
          ...((au ?? []) as AuditRow[]).map((x) => x.user_id ?? ""),
        ].filter(Boolean)
      )
    );
    if (ids.length) {
      const { data: profs } = await (supabase as any)
        .from("profiles")
        .select("id, full_name, email")
        .in("id", ids);
      const map: Record<string, string> = {};
      ((profs ?? []) as Array<{ id: string; full_name: string | null; email: string | null }>).forEach(
        (p) => {
          map[p.id] = p.full_name?.trim() || p.email || p.id;
        }
      );
      setUserNames(map);
    } else {
      setUserNames({});
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      await loadAlerts();
      if (isAdmin) await loadHistory();
    } catch (err: any) {
      toast.error("Erro ao carregar alertas: " + (err?.message ?? "desconhecido"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    void loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterAlertKey, filterFrom, filterTo, page]);

  const updateField = (id: string, patch: Partial<SystemAlert>) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  };

  const save = async (alert: SystemAlert) => {
    setSavingId(alert.id);
    try {
      const { error } = await (supabase as any)
        .from("system_alerts")
        .update({
          title: alert.title,
          description: alert.description,
          link: alert.link,
          enabled: alert.enabled,
          max_views: alert.max_views,
          display_seconds: alert.display_seconds,
          show_on_login: alert.show_on_login,
        })
        .eq("id", alert.id);
      if (error) throw error;
      toast.success("Alerta atualizado.");
    } catch (err: any) {
      toast.error("Erro ao salvar: " + (err?.message ?? "desconhecido"));
    } finally {
      setSavingId(null);
    }
  };

  const resetCounter = async (alert_key: string) => {
    if (!confirm(`Zerar o contador de visualizações de "${alert_key}" para todos os usuários?`)) return;
    try {
      const { error } = await (supabase as any)
        .from("user_alert_views")
        .delete()
        .eq("alert_key", alert_key);
      if (error) throw error;
      toast.success("Contadores zerados.");
      await load();
    } catch (err: any) {
      toast.error("Erro ao zerar: " + (err?.message ?? "desconhecido"));
    }
  };

  // ===== Editor (criar / editar / excluir) =====
  const openCreate = () => {
    setEditor({ ...emptyEditor, open: true, mode: "create" });
    setAiPrompt("");
  };

  const openEdit = (a: SystemAlert) => {
    setEditor({
      open: true,
      mode: "edit",
      id: a.id,
      alert_key: a.alert_key,
      title: a.title,
      description: a.description ?? "",
      link: a.link ?? "",
      video_url: a.video_url ?? "",
      enabled: a.enabled,
      show_on_login: a.show_on_login,
      max_views: a.max_views,
      display_seconds: a.display_seconds,
    });

    setAiPrompt("");
  };

  const slugify = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60);

  const saveEditor = async () => {
    const title = editor.title.trim();
    if (!title) {
      toast.error("Informe o título do alerta.");
      return;
    }
    let alert_key = editor.alert_key.trim() || slugify(title);
    if (!alert_key) {
      toast.error("Informe a chave do alerta.");
      return;
    }
    setEditorSaving(true);
    try {
      const payload = {
        alert_key,
        title,
        description: editor.description.trim() || null,
        link: editor.link.trim() || null,
        video_url: editor.video_url.trim() || null,
        enabled: editor.enabled,
        show_on_login: editor.show_on_login,
        max_views: Math.max(1, Number(editor.max_views) || 1),
        display_seconds: Math.max(1, Number(editor.display_seconds) || 1),
      };

      if (editor.mode === "create") {
        const { error } = await (supabase as any).from("system_alerts").insert(payload);
        if (error) throw error;
        toast.success("Alerta criado.");
      } else {
        const { error } = await (supabase as any)
          .from("system_alerts")
          .update(payload)
          .eq("id", editor.id);
        if (error) throw error;
        toast.success("Alerta atualizado.");
      }
      setEditor(emptyEditor);
      await load();
    } catch (err: any) {
      toast.error("Erro ao salvar: " + (err?.message ?? "desconhecido"));
    } finally {
      setEditorSaving(false);
    }
  };

  const deleteAlert = async (a: SystemAlert) => {
    if (!confirm(`Excluir definitivamente o alerta "${a.title}"?`)) return;
    try {
      const { error } = await (supabase as any)
        .from("system_alerts")
        .delete()
        .eq("id", a.id);
      if (error) throw error;
      toast.success("Alerta excluído.");
      await load();
    } catch (err: any) {
      toast.error("Erro ao excluir: " + (err?.message ?? "desconhecido"));
    }
  };

  // ===== Geração com ajuda da IA =====
  const aiGenerate = async () => {
    const prompt = aiPrompt.trim();
    if (!prompt) {
      toast.error("Descreva o aviso que a IA deve criar.");
      return;
    }
    setAiLoading(true);
    try {
      const systemPrompt =
        'Você é um assistente que cria avisos curtos para um sistema corporativo. ' +
        'Responda SOMENTE com um JSON válido no formato: ' +
        '{"title": "string (máx 80 chars)", "description": "string (máx 400 chars, pode usar emojis)", "link": "string ou null"}. ' +
        "Nada além do JSON.";
      const { data, error } = await (supabase as any).functions.invoke("chat-with-ai", {
        body: { message: prompt, history: [], systemPrompt },
      });
      if (error) throw error;
      const raw: string = data?.reply ?? "";
      const match = raw.match(/\{[\s\S]*\}/);
      if (!match) throw new Error("A IA não retornou JSON válido.");
      const parsed = JSON.parse(match[0]) as {
        title?: string;
        description?: string;
        link?: string | null;
      };
      setEditor((prev) => ({
        ...prev,
        title: (parsed.title ?? prev.title).slice(0, 200),
        description: (parsed.description ?? prev.description).slice(0, 2000),
        link: parsed.link ?? prev.link,
        alert_key: prev.alert_key || slugify(parsed.title ?? prev.title),
      }));
      toast.success("Conteúdo gerado pela IA.");
    } catch (err: any) {
      toast.error("Falha na IA: " + (err?.message ?? "desconhecido"));
    } finally {
      setAiLoading(false);
    }
  };


  const toCsv = (rows: Record<string, unknown>[]) => {
    if (!rows.length) return "";
    const headers = Object.keys(rows[0]);
    const escape = (v: unknown) => {
      const s = v == null ? "" : String(v);
      return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return [headers.join(";"), ...rows.map((r) => headers.map((h) => escape(r[h])).join(";"))].join("\n");
  };

  const download = (filename: string, csv: string) => {
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportAuditAllPages = async () => {
    try {
      let q = (supabase as any)
        .from("user_alert_audit_log")
        .select("id, user_id, alert_key, action, created_at")
        .order("created_at", { ascending: false })
        .limit(10000);
      if (filterAlertKey !== "all") q = q.eq("alert_key", filterAlertKey);
      if (filterFrom) q = q.gte("created_at", filterFrom);
      if (filterTo) q = q.lte("created_at", filterTo);
      const { data, error } = await q;
      if (error) throw error;
      download(`auditoria-alertas-${Date.now()}.csv`, toCsv(data ?? []));
    } catch (err: any) {
      toast.error("Falha ao exportar auditoria: " + (err?.message ?? "desconhecido"));
    }
  };

  const exportViewsCsv = () => {
    download(`visualizacoes-alertas-${Date.now()}.csv`, toCsv(views as unknown as Record<string, unknown>[]));
  };



  if (!isAdmin) {
    return (
      <div className="p-6">
        <Card>
          <CardHeader>
            <CardTitle>Acesso restrito</CardTitle>
            <CardDescription>
              Somente administradores podem gerenciar os alertas do sistema.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Bell className="h-6 w-6" /> Alertas do Sistema
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure os alertas exibidos no login dos usuários. As visualizações
            são guardadas no banco e sobrevivem a atualizações do sistema.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4 mr-2" />
            Novo alerta
          </Button>
        </div>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
        </div>
      )}

      <div className="grid gap-4">
        {alerts.map((a) => (
          <Card key={a.id}>
            <CardHeader>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <CardTitle className="text-base">{a.title}</CardTitle>
                  <CardDescription>
                    <Badge variant="outline" className="font-mono text-xs">
                      {a.alert_key}
                    </Badge>
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Label htmlFor={`enabled-${a.id}`} className="text-xs">
                    Ativo
                  </Label>
                  <Switch
                    id={`enabled-${a.id}`}
                    checked={a.enabled}
                    onCheckedChange={(v) => updateField(a.id, { enabled: v })}
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Título</Label>
                  <Input
                    value={a.title}
                    onChange={(e) => updateField(a.id, { title: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Link (opcional)</Label>
                  <Input
                    value={a.link ?? ""}
                    onChange={(e) => updateField(a.id, { link: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Descrição</Label>
                <Textarea
                  rows={3}
                  value={a.description ?? ""}
                  onChange={(e) => updateField(a.id, { description: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="space-y-2">
                  <Label>Máx. visualizações</Label>
                  <Input
                    type="number"
                    min={1}
                    value={a.max_views}
                    onChange={(e) =>
                      updateField(a.id, { max_views: Number(e.target.value) || 1 })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>Tempo (seg.)</Label>
                  <Input
                    type="number"
                    min={1}
                    value={a.display_seconds}
                    onChange={(e) =>
                      updateField(a.id, { display_seconds: Number(e.target.value) || 1 })
                    }
                  />
                </div>
                <div className="space-y-2 flex flex-col">
                  <Label className="text-xs">Mostrar no login</Label>
                  <Switch
                    checked={a.show_on_login}
                    onCheckedChange={(v) => updateField(a.id, { show_on_login: v })}
                  />
                </div>
                <div className="flex items-end gap-2">
                  <Button
                    onClick={() => save(a)}
                    disabled={savingId === a.id}
                    className="w-full"
                  >
                    {savingId === a.id ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4 mr-2" />
                    )}
                    Salvar
                  </Button>
                </div>
              </div>

              <div className="pt-2 border-t flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => openEdit(a)}>
                  Editar
                </Button>
                <Button variant="outline" size="sm" onClick={() => setPreviewAlert(a)}>
                  <Eye className="h-4 w-4 mr-2" />
                  Visualizar
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => resetCounter(a.alert_key)}
                >
                  Zerar contador de todos os usuários
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  className="ml-auto"
                  onClick={() => deleteAlert(a)}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Excluir
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Histórico e auditoria</CardTitle>
          <CardDescription>
            Filtre por alerta e período. A auditoria registra cada exibição,
            dispensa ou interação no login.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="space-y-1">
              <Label className="text-xs">Alerta</Label>
              <select
                className="w-full h-9 rounded-md border bg-background px-2 text-sm"
                value={filterAlertKey}
                onChange={(e) => {
                  setPage(0);
                  setFilterAlertKey(e.target.value);
                }}
              >
                <option value="all">Todos</option>
                {alerts.map((a) => (
                  <option key={a.id} value={a.alert_key}>
                    {a.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">De</Label>
              <Input
                type="datetime-local"
                value={filterFrom}
                onChange={(e) => {
                  setPage(0);
                  setFilterFrom(e.target.value);
                }}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Até</Label>
              <Input
                type="datetime-local"
                value={filterTo}
                onChange={(e) => {
                  setPage(0);
                  setFilterTo(e.target.value);
                }}
              />
            </div>
            <div className="flex items-end gap-2 flex-wrap">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFilterAlertKey("all");
                  setFilterFrom("");
                  setFilterTo("");
                  setPage(0);
                }}
              >
                Limpar filtros
              </Button>
              <Button variant="outline" size="sm" onClick={exportViewsCsv}>
                Exportar visualizações (CSV)
              </Button>
              <Button variant="outline" size="sm" onClick={exportAuditAllPages}>
                Exportar auditoria (CSV)
              </Button>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold mb-2">
              Últimas visualizações por usuário
            </h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Usuário</TableHead>
                  <TableHead>Alerta</TableHead>
                  <TableHead className="text-right">Vezes vistas</TableHead>
                  <TableHead>Última visualização</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {views.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground">
                      Nenhuma visualização registrada.
                    </TableCell>
                  </TableRow>
                ) : (
                  views.map((v, i) => (
                    <TableRow key={`${v.user_id}-${v.alert_key}-${i}`}>
                      <TableCell className="text-sm">
                        {userNames[v.user_id] ?? v.user_id}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-mono text-xs">
                          {v.alert_key}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">{v.view_count}</TableCell>
                      <TableCell>
                        {v.last_viewed_at
                          ? new Date(v.last_viewed_at).toLocaleString("pt-BR")
                          : "—"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div>
            <h3 className="text-sm font-semibold mb-2">
              Auditoria de interações ({auditTotal})
            </h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Quando</TableHead>
                  <TableHead>Usuário</TableHead>
                  <TableHead>Alerta</TableHead>
                  <TableHead>Ação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {audit.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground">
                      Sem registros para os filtros atuais.
                    </TableCell>
                  </TableRow>
                ) : (
                  audit.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        {new Date(r.created_at).toLocaleString("pt-BR")}
                      </TableCell>
                      <TableCell className="text-sm">
                        {r.user_id ? (userNames[r.user_id] ?? r.user_id) : "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-mono text-xs">
                          {r.alert_key}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{r.action}</Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>

            <div className="flex items-center justify-between pt-3">
              <span className="text-xs text-muted-foreground">
                Página {page + 1} de {Math.max(1, Math.ceil(auditTotal / PAGE_SIZE))}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Anterior
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={(page + 1) * PAGE_SIZE >= auditTotal}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Próxima
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Editor (criar / editar) com pré-visualização e ajuda da IA */}
      <Dialog
        open={editor.open}
        onOpenChange={(v) => setEditor((p) => ({ ...p, open: v }))}
      >
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editor.mode === "create" ? "Novo alerta do sistema" : "Editar alerta"}
            </DialogTitle>
            <DialogDescription>
              Cadastre o conteúdo, configure o comportamento no login e veja como
              será exibido para o usuário.
            </DialogDescription>
          </DialogHeader>

          <div className="grid lg:grid-cols-2 gap-6">
            {/* Formulário */}
            <div className="space-y-4">
              <div className="rounded-md border bg-muted/30 p-3 space-y-2">
                <Label className="text-xs flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5" /> Gerar com ajuda da IA
                </Label>
                <Textarea
                  rows={2}
                  placeholder="Ex.: Aviso para os usuários conferirem a pasta de spam quando não receberem e-mails do sistema."
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={aiGenerate}
                  disabled={aiLoading}
                >
                  {aiLoading ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4 mr-2" />
                  )}
                  Gerar com IA
                </Button>
              </div>

              <div className="space-y-2">
                <Label>Título</Label>
                <Input
                  value={editor.title}
                  onChange={(e) =>
                    setEditor((p) => ({
                      ...p,
                      title: e.target.value,
                      alert_key:
                        p.mode === "create" && (!p.alert_key || p.alert_key === slugify(p.title))
                          ? slugify(e.target.value)
                          : p.alert_key,
                    }))
                  }
                  placeholder="Ex.: Verifique a pasta de Spam"
                />
              </div>

              <div className="space-y-2">
                <Label>Chave (identificador)</Label>
                <Input
                  value={editor.alert_key}
                  onChange={(e) =>
                    setEditor((p) => ({ ...p, alert_key: slugify(e.target.value) }))
                  }
                  disabled={editor.mode === "edit"}
                  placeholder="ex.: spam_warning"
                />
                <p className="text-[11px] text-muted-foreground">
                  Usada internamente. Não pode ser alterada depois.
                </p>
              </div>

              <div className="space-y-2">
                <Label>Descrição</Label>
                <Textarea
                  rows={4}
                  value={editor.description}
                  onChange={(e) =>
                    setEditor((p) => ({ ...p, description: e.target.value }))
                  }
                  placeholder="Mensagem que o usuário verá."
                />
              </div>

              <div className="space-y-2">
                <Label>Link (opcional)</Label>
                <Input
                  value={editor.link}
                  onChange={(e) => setEditor((p) => ({ ...p, link: e.target.value }))}
                  placeholder="https://..."
                />
              </div>

              <div className="space-y-2">
                <Label>Vídeo de instrução (URL — opcional)</Label>
                <Input
                  value={editor.video_url}
                  onChange={(e) => setEditor((p) => ({ ...p, video_url: e.target.value }))}
                  placeholder="https://... (YouTube, MP4, etc.)"
                />
                <p className="text-[11px] text-muted-foreground">
                  Quando preenchido, o usuário verá um botão <strong>Assistir vídeo</strong> no aviso.
                </p>
              </div>


              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Máx. visualizações</Label>
                  <Input
                    type="number"
                    min={1}
                    value={editor.max_views}
                    onChange={(e) =>
                      setEditor((p) => ({
                        ...p,
                        max_views: Number(e.target.value) || 1,
                      }))
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>Tempo (seg.)</Label>
                  <Input
                    type="number"
                    min={1}
                    value={editor.display_seconds}
                    onChange={(e) =>
                      setEditor((p) => ({
                        ...p,
                        display_seconds: Number(e.target.value) || 1,
                      }))
                    }
                  />
                </div>
              </div>

              <div className="flex items-center gap-6">
                <div className="flex items-center gap-2">
                  <Switch
                    checked={editor.enabled}
                    onCheckedChange={(v) => setEditor((p) => ({ ...p, enabled: v }))}
                  />
                  <Label className="text-xs">Ativo</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={editor.show_on_login}
                    onCheckedChange={(v) =>
                      setEditor((p) => ({ ...p, show_on_login: v }))
                    }
                  />
                  <Label className="text-xs">Mostrar no login</Label>
                </div>
              </div>
            </div>

            {/* Pré-visualização */}
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                Pré-visualização
              </Label>
              <div className="rounded-xl border bg-background shadow-lg p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="rounded-full bg-amber-100 text-amber-700 p-2">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-base leading-tight">
                      {editor.title || "Título do alerta"}
                    </h3>
                    <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap">
                      {editor.description || "A descrição aparecerá aqui para o usuário."}
                    </p>
                    {editor.link && (
                      <a
                        href={editor.link}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-sm text-primary mt-2 underline-offset-2 hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Abrir link
                      </a>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-2 border-t">
                  <Badge variant={editor.enabled ? "default" : "outline"}>
                    {editor.enabled ? "Ativo" : "Inativo"}
                  </Badge>
                  {editor.show_on_login && <Badge variant="secondary">Login</Badge>}
                  <Badge variant="outline">
                    {editor.max_views}× máx.
                  </Badge>
                  <Badge variant="outline">{editor.display_seconds}s</Badge>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setEditor(emptyEditor)}
              disabled={editorSaving}
            >
              Cancelar
            </Button>
            <Button onClick={saveEditor} disabled={editorSaving}>
              {editorSaving ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              {editor.mode === "create" ? "Criar alerta" : "Salvar alterações"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pré-visualização: como o alerta aparecerá ao usuário no login */}
      <Dialog open={!!previewAlert} onOpenChange={(o) => !o && setPreviewAlert(null)}>
        <DialogContent className="max-w-lg alert-flash-glow">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <AlertTriangle className="h-5 w-5 text-amber-500" aria-hidden="true" />
              {previewAlert?.title || "Título do alerta"}
            </DialogTitle>
            {previewAlert?.description && (
              <DialogDescription className="pt-2 text-sm leading-relaxed whitespace-pre-wrap">
                {previewAlert.description}
              </DialogDescription>
            )}
          </DialogHeader>

          <div className="text-xs rounded-md border px-2 py-1 text-muted-foreground">
            Exibição 1 de {previewAlert?.max_views ?? 1}. Restam{" "}
            {Math.max(0, (previewAlert?.max_views ?? 1) - 1)} exibição(ões). Após{" "}
            {previewAlert?.max_views ?? 3}× o aviso será dispensado automaticamente.
          </div>

          {previewAlert?.link && (
            <div className="py-2">
              <Button asChild size="lg" className="w-full font-semibold">
                <a href={previewAlert.link} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="mr-2 h-4 w-4" />
                  Abrir link do aviso
                </a>
              </Button>
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-2">
            {previewAlert?.video_url && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.open(previewAlert.video_url!, "_blank", "noopener,noreferrer")}
              >
                <PlayCircle className="mr-2 h-4 w-4" />
                Assistir vídeo
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                toast.info("Pré-visualização: o usuário não veria mais este aviso.");
                setPreviewAlert(null);
              }}
            >
              Não mostrar novamente
            </Button>
            <Button variant="secondary" size="sm" className="ml-auto" onClick={() => setPreviewAlert(null)}>
              Entendi
            </Button>
          </div>


          <p className="text-[11px] text-muted-foreground pt-1 border-t mt-2">
            Pré-visualização — fecha automaticamente em {previewAlert?.display_seconds ?? 10}s no login real,
            com brilho de destaque enquanto estiver visível.
          </p>
        </DialogContent>
      </Dialog>

    </div>
  );
}

