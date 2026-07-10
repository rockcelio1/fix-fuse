import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { AlertTriangle, Loader2, Search, Trash2, RotateCcw, Eye, Archive, CheckCircle2, Copy, Download } from "lucide-react";
import { Navigate } from "react-router-dom";
import { UserNewBadge } from "@/components/UserNewBadge";
import { appEmailService } from "@/services/appEmailService";

type ReportRow = any;

const STATUS_LABELS: Record<string, string> = {
  novo: "Novo",
  em_analise: "Em análise",
  aguardando_informacao: "Aguardando informação",
  corrigido: "Corrigido",
  rejeitado: "Rejeitado",
  arquivado: "Arquivado",
};

const PRIORITY_LABELS: Record<string, string> = {
  baixa: "Baixa", media: "Média", alta: "Alta", critica: "Crítica",
};

const PRIORITY_COLOR: Record<string, string> = {
  baixa: "bg-slate-500", media: "bg-blue-500", alta: "bg-orange-500", critica: "bg-red-600",
};

const STATUS_COLOR: Record<string, string> = {
  novo: "bg-blue-600 text-white border-transparent",
  em_analise: "bg-amber-500 text-white border-transparent",
  aguardando_informacao: "bg-orange-500 text-white border-transparent",
  corrigido: "bg-green-600 text-white border-transparent",
  rejeitado: "bg-red-600 text-white border-transparent",
  arquivado: "bg-slate-500 text-white border-transparent",
};

export default function IssueReportsAdminPage() {
  const { role, loading: userLoading } = useCurrentUser();
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"active" | "deleted">("active");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<ReportRow | null>(null);
  const [attachments, setAttachments] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<ReportRow | null>(null);
  const [confirmHardDelete, setConfirmHardDelete] = useState<ReportRow | null>(null);

  const isAdmin = role === "administrador";

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("system_issue_reports")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) toast.error("Falha ao carregar relatórios.", { description: error.message });
    setReports(data || []);
    setLoading(false);
  };

  useEffect(() => {
    if (!isAdmin) return;
    load();
    const ch = supabase
      .channel(`system_issue_reports:admin:${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "system_issue_reports" }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [isAdmin]);

  const openDetails = async (r: ReportRow) => {
    setSelected(r);
    setResolutionNotes(r.resolution_notes || "");
    const [att, hist] = await Promise.all([
      supabase.from("system_issue_report_attachments").select("*").eq("report_id", r.id),
      supabase.from("system_issue_report_history").select("*").eq("report_id", r.id).order("created_at", { ascending: false }),
    ]);
    setAttachments(att.data || []);
    setHistory(hist.data || []);

    // Generate signed URLs
    if (att.data?.length) {
      const withUrls = await Promise.all(att.data.map(async (a: any) => {
        const { data } = await supabase.storage.from("issue-reports").createSignedUrl(a.file_path, 3600);
        return { ...a, signed_url: data?.signedUrl };
      }));
      setAttachments(withUrls);
    }
  };

  const updateReport = async (id: string, patch: any, eventDescription?: string) => {
    const { error } = await supabase.from("system_issue_reports").update(patch).eq("id", id);
    if (error) {
      toast.error("Falha ao atualizar.", { description: error.message });
      return false;
    }
    if (eventDescription) {
      await supabase.from("system_issue_report_history").insert({
        report_id: id,
        event_type: patch.status ? "status_changed" : "updated",
        new_value: patch.status || null,
        description: eventDescription,
        created_by: (await supabase.auth.getUser()).data.user?.id,
      });
    }
    return true;
  };

  const changeStatus = async (r: ReportRow, status: string) => {
    const patch: any = { status };
    if (status === "corrigido") patch.resolved_at = new Date().toISOString();
    if (resolutionNotes) patch.resolution_notes = resolutionNotes;
    const ok = await updateReport(r.id, patch, `Status alterado para "${STATUS_LABELS[status]}"`);
    if (ok) {
      toast.success("Status atualizado.");
      // Notifica por e-mail o autor do relatório sobre a mudança de status.
      if (r.reporter_email) {
        try {
          await appEmailService.send({
            to: r.reporter_email,
            subject: `Relatório de erro — ${STATUS_LABELS[status] || status}: ${r.title}`,
            templateName: "issue-report-status",
            payload: {
              title: r.title,
              status,
              reporterName: r.reporter_name || "usuário",
              notes: resolutionNotes || r.resolution_notes || "",
              link: `${window.location.origin}/admin/issue-reports`,
            },
            idempotencyKey: `issue-report-${r.id}-${status}-${Date.now()}`,
          });
        } catch (e) {
          console.error("[issue-reports] Falha ao enviar e-mail de status:", e);
        }
      }
      load();
      setSelected(null);
    }
  };

  const assignSelf = async (r: ReportRow) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const ok = await updateReport(r.id, { assigned_admin_id: user.id, status: "em_analise" }, "Atendimento assumido");
    if (ok) { toast.success("Atendimento assumido."); load(); }
  };

  const softDelete = async (r: ReportRow) => {
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("system_issue_reports")
      .update({ deleted_at: new Date().toISOString(), deleted_by: user?.id })
      .eq("id", r.id);
    if (error) { toast.error("Falha ao excluir.", { description: error.message }); return; }
    await supabase.from("system_issue_report_history").insert({
      report_id: r.id, event_type: "deleted", description: "Relato excluído (lógico)", created_by: user?.id,
    });
    toast.success("Relatório enviado para excluídos.");
    setConfirmDelete(null);
    load();
  };

  const restore = async (r: ReportRow) => {
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("system_issue_reports")
      .update({ deleted_at: null, deleted_by: null })
      .eq("id", r.id);
    if (error) { toast.error("Falha ao restaurar.", { description: error.message }); return; }
    await supabase.from("system_issue_report_history").insert({
      report_id: r.id, event_type: "restored", description: "Relato restaurado", created_by: user?.id,
    });
    toast.success("Relatório restaurado.");
    load();
  };

  const hardDelete = async (r: ReportRow) => {
    const { error } = await supabase.from("system_issue_reports").delete().eq("id", r.id);
    if (error) { toast.error("Falha ao excluir.", { description: error.message }); return; }
    toast.success("Relatório excluído permanentemente.");
    setConfirmHardDelete(null);
    load();
  };

  const filtered = useMemo(() => {
    let list = reports.filter(r => tab === "deleted" ? r.deleted_at : !r.deleted_at);
    if (statusFilter !== "all") list = list.filter(r => r.status === statusFilter);
    if (priorityFilter !== "all") list = list.filter(r => r.priority === priorityFilter);
    if (typeFilter !== "all") list = list.filter(r => r.report_type === typeFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(r =>
        r.title?.toLowerCase().includes(q) ||
        r.description?.toLowerCase().includes(q) ||
        r.reporter_name?.toLowerCase().includes(q) ||
        r.reporter_email?.toLowerCase().includes(q)
      );
    }
    return list;
  }, [reports, tab, statusFilter, priorityFilter, typeFilter, search]);

  const counts = useMemo(() => {
    const active = reports.filter(r => !r.deleted_at);
    return {
      novos: active.filter(r => r.status === "novo").length,
      em_analise: active.filter(r => r.status === "em_analise").length,
      aguardando: active.filter(r => r.status === "aguardando_informacao").length,
      corrigidos: active.filter(r => r.status === "corrigido").length,
      criticos: active.filter(r => r.priority === "critica" && r.status !== "corrigido").length,
      total: active.length,
    };
  }, [reports]);

  if (userLoading) return <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <AlertTriangle className="h-7 w-7 text-amber-500" />
        <div>
          <h1 className="text-2xl font-black tracking-tight">Relatórios de Erro</h1>
          <p className="text-sm text-muted-foreground">Mostra problemas e sugestões enviados pelos usuários.</p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        {[
          { label: "Novos", value: counts.novos, color: "text-blue-600", apply: () => { setTab("active"); setStatusFilter("novo"); setPriorityFilter("all"); } },
          { label: "Em análise", value: counts.em_analise, color: "text-amber-600", apply: () => { setTab("active"); setStatusFilter("em_analise"); setPriorityFilter("all"); } },
          { label: "Aguardando info", value: counts.aguardando, color: "text-orange-600", apply: () => { setTab("active"); setStatusFilter("aguardando_informacao"); setPriorityFilter("all"); } },
          { label: "Corrigidos", value: counts.corrigidos, color: "text-green-600", apply: () => { setTab("active"); setStatusFilter("corrigido"); setPriorityFilter("all"); } },
          { label: "Críticos", value: counts.criticos, color: "text-red-600", apply: () => { setTab("active"); setStatusFilter("all"); setPriorityFilter("critica"); } },
          { label: "Total", value: counts.total, color: "", apply: () => { setTab("active"); setStatusFilter("all"); setPriorityFilter("all"); setTypeFilter("all"); setSearch(""); } },
        ].map((c) => (
          <Card
            key={c.label}
            role="button"
            tabIndex={0}
            onClick={c.apply}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); c.apply(); } }}
            className="cursor-pointer transition-all hover:border-primary hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{c.label}</p>
              <p className={`text-2xl font-black ${c.color}`}>{c.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs value={tab} onValueChange={(v: any) => setTab(v)}>
        <TabsList>
          <TabsTrigger value="active">Ativos</TabsTrigger>
          <TabsTrigger value="deleted">Excluídos</TabsTrigger>
        </TabsList>

        <Card className="mt-4">
          <CardHeader>
            <div className="flex flex-wrap gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input className="pl-9" placeholder="Buscar título, descrição, usuário..." value={search} onChange={e => setSearch(e.target.value)} />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[170px]"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos status</SelectItem>
                  {Object.entries(STATUS_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                <SelectTrigger className="w-[150px]"><SelectValue placeholder="Prioridade" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  {Object.entries(PRIORITY_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-[180px]"><SelectValue placeholder="Tipo" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos tipos</SelectItem>
                  <SelectItem value="erro_sistema">Erro no sistema</SelectItem>
                  <SelectItem value="problema_acesso">Problema de acesso</SelectItem>
                  <SelectItem value="lentidao">Lentidão</SelectItem>
                  <SelectItem value="tela_quebrada">Tela quebrada</SelectItem>
                  <SelectItem value="botao_nao_funciona">Botão não funciona</SelectItem>
                  <SelectItem value="dados_incorretos">Dados incorretos</SelectItem>
                  <SelectItem value="sugestao_melhoria">Sugestão de melhoria</SelectItem>
                  <SelectItem value="outro">Outro</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
            ) : filtered.length === 0 ? (
              <p className="text-center text-muted-foreground py-10">Nenhum relatório encontrado.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b text-left">
                    <tr className="text-xs uppercase text-muted-foreground">
                      <th className="p-2">Data</th>
                      <th className="p-2">Usuário</th>
                      <th className="p-2">Título</th>
                      <th className="p-2">Tela</th>
                      <th className="p-2">Prioridade</th>
                      <th className="p-2">Status</th>
                      <th className="p-2 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(r => (
                      <tr
                        key={r.id}
                        onClick={() => openDetails(r)}
                        className="border-b cursor-pointer hover:bg-muted/40 focus:outline-none focus:bg-muted/40"
                        tabIndex={0}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); openDetails(r); } }}
                      >
                        <td className="p-2 whitespace-nowrap text-xs">
                          {new Date(r.created_at).toLocaleString("pt-BR")}
                          <UserNewBadge createdAt={r.created_at} className="ml-1" />
                        </td>
                        <td className="p-2">
                          <div className="font-medium">{r.reporter_name || "-"}</div>
                          <div className="text-xs text-muted-foreground">{r.reporter_email}</div>
                        </td>
                        <td className="p-2 max-w-[260px] truncate" title={r.title}>{r.title}</td>
                        <td className="p-2 text-xs text-muted-foreground">{r.current_route || "-"}</td>
                        <td className="p-2">
                          <Badge className={`${PRIORITY_COLOR[r.priority]} text-white`}>{PRIORITY_LABELS[r.priority]}</Badge>
                        </td>
                        <td className="p-2">
                          <Badge className={STATUS_COLOR[r.status] || "bg-slate-500 text-white border-transparent"}>
                            {STATUS_LABELS[r.status]}
                          </Badge>
                        </td>
                        <td className="p-2 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex gap-1 justify-end">
                            <Button size="icon" variant="ghost" onClick={() => openDetails(r)} title="Ver detalhes"><Eye className="h-4 w-4" /></Button>
                            {tab === "active" ? (
                              <Button size="icon" variant="ghost" onClick={() => setConfirmDelete(r)} title="Excluir"><Trash2 className="h-4 w-4" /></Button>
                            ) : (
                              <>
                                <Button size="icon" variant="ghost" onClick={() => restore(r)} title="Restaurar"><RotateCcw className="h-4 w-4" /></Button>
                                <Button size="icon" variant="ghost" onClick={() => setConfirmHardDelete(r)} title="Excluir definitivamente"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </Tabs>

      {/* Detail dialog */}
      <Dialog open={!!selected} onOpenChange={(v) => { if (!v) setSelected(null); }}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Badge className={`${PRIORITY_COLOR[selected.priority]} text-white`}>{PRIORITY_LABELS[selected.priority]}</Badge>
                  {selected.title}
                </DialogTitle>
                <DialogDescription>
                  {selected.reporter_name} • {selected.reporter_email} • {new Date(selected.created_at).toLocaleString("pt-BR")}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <section>
                  <h4 className="font-semibold text-sm mb-1">Descrição</h4>
                  <p className="text-sm whitespace-pre-wrap bg-muted/30 p-3 rounded">{selected.description}</p>
                </section>

                <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-xs">
                  <Info label="Tipo" value={selected.report_type} />
                  <Info label="Status" value={STATUS_LABELS[selected.status]} />
                  <Info label="Perfil" value={selected.reporter_role || "-"} />
                  <Info label="Rota" value={selected.current_route || "-"} />
                  <Info label="Navegador" value={selected.browser || "-"} />
                  <Info label="SO" value={selected.operating_system || "-"} />
                  <Info label="Dispositivo" value={selected.device || "-"} />
                  <Info label="Resolução" value={selected.screen_resolution || "-"} />
                  <Info label="Versão" value={selected.app_version || "-"} />
                </div>

                {attachments.length > 0 && (
                  <section>
                    <h4 className="font-semibold text-sm mb-2">Anexos ({attachments.length})</h4>
                    <div className="grid grid-cols-3 gap-2">
                      {attachments.map((a: any) => (
                        <a key={a.id} href={a.signed_url} target="_blank" rel="noreferrer" className="border rounded p-1 hover:border-primary">
                          {a.signed_url ? <img src={a.signed_url} alt={a.file_name} className="w-full h-24 object-cover rounded" /> : <div className="h-24 bg-muted" />}
                          <p className="text-[10px] truncate mt-1">{a.file_name}</p>
                        </a>
                      ))}
                    </div>
                  </section>
                )}

                <section>
                  <h4 className="font-semibold text-sm mb-2">Notas de resolução</h4>
                  <Textarea value={resolutionNotes} onChange={e => setResolutionNotes(e.target.value)} rows={3} placeholder="Observações internas..." />
                </section>

                <section>
                  <h4 className="font-semibold text-sm mb-2">Histórico</h4>
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {history.map(h => (
                      <div key={h.id} className="text-xs border-l-2 border-primary/40 pl-2 py-1">
                        <span className="font-medium">{h.event_type}</span> — {h.description}
                        <span className="text-muted-foreground ml-2">{new Date(h.created_at).toLocaleString("pt-BR")}</span>
                      </div>
                    ))}
                    {!history.length && <p className="text-xs text-muted-foreground">Sem histórico.</p>}
                  </div>
                </section>
              </div>

              <DialogFooter className="flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => assignSelf(selected)}>Assumir atendimento</Button>
                <Button variant="outline" size="sm" onClick={() => changeStatus(selected, "em_analise")}>Em análise</Button>
                <Button variant="outline" size="sm" onClick={() => changeStatus(selected, "aguardando_informacao")}>Solicitar info</Button>
                <Button variant="outline" size="sm" onClick={() => changeStatus(selected, "corrigido")}><CheckCircle2 className="h-4 w-4 mr-1" /> Corrigido</Button>
                <Button variant="outline" size="sm" onClick={() => changeStatus(selected, "arquivado")}><Archive className="h-4 w-4 mr-1" /> Arquivar</Button>
                <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(JSON.stringify(selected, null, 2)); toast.success("Detalhes copiados."); }}><Copy className="h-4 w-4 mr-1" />Copiar</Button>
                <Button variant="destructive" size="sm" onClick={() => { setConfirmDelete(selected); }}><Trash2 className="h-4 w-4 mr-1" /> Excluir</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirmDelete} onOpenChange={(v) => !v && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deseja realmente excluir este relatório?</AlertDialogTitle>
            <AlertDialogDescription>Essa ação removerá o relatório da visualização padrão. Você poderá restaurá-lo na aba "Excluídos".</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirmDelete && softDelete(confirmDelete)}>Confirmar exclusão</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!confirmHardDelete} onOpenChange={(v) => !v && setConfirmHardDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir permanentemente?</AlertDialogTitle>
            <AlertDialogDescription>Esta ação NÃO pode ser desfeita. O relatório e seus anexos serão removidos.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive" onClick={() => confirmHardDelete && hardDelete(confirmHardDelete)}>Excluir definitivamente</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-muted/20 rounded p-2">
      <div className="text-[10px] uppercase text-muted-foreground">{label}</div>
      <div className="font-medium break-all">{value}</div>
    </div>
  );
}
