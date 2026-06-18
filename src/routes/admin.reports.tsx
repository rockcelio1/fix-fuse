import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { Download, FileText, History, Loader2, RefreshCw, FileBarChart2 } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

type Period = "7" | "30" | "90" | "365";
type DataType = "tickets" | "comentarios" | "avaliacoes" | "notificacoes" | "anexos";

const DATA_TYPE_LABELS: Record<DataType, string> = {
  tickets: "Chamados",
  comentarios: "Comentários",
  avaliacoes: "Avaliações",
  notificacoes: "Notificações",
  anexos: "Anexos",
};

const PERIOD_LABELS: Record<Period, string> = {
  "7": "Últimos 7 dias",
  "30": "Últimos 30 dias",
  "90": "Últimos 90 dias",
  "365": "Últimos 12 meses",
};

interface ReportSummary {
  tickets?: { total: number; abertos: number; resolvidos: number; fechados: number };
  comentarios?: { total: number };
  avaliacoes?: { total: number; mediaNota: number };
  notificacoes?: { total: number; naoLidas: number };
  anexos?: { total: number };
}

async function buildSummary(periodDays: number, types: DataType[]): Promise<ReportSummary> {
  const since = new Date(Date.now() - periodDays * 24 * 60 * 60 * 1000).toISOString();
  const summary: ReportSummary = {};

  if (types.includes("tickets")) {
    const { data } = await supabase
      .from("tickets")
      .select("status")
      .gte("created_at", since);
    const rows = data ?? [];
    summary.tickets = {
      total: rows.length,
      abertos: rows.filter((r: any) => r.status === "aberto").length,
      resolvidos: rows.filter((r: any) => r.status === "resolvido").length,
      fechados: rows.filter((r: any) => r.status === "fechado").length,
    };
  }
  if (types.includes("comentarios")) {
    const { count } = await supabase
      .from("ticket_comments")
      .select("id", { count: "exact", head: true })
      .gte("created_at", since);
    summary.comentarios = { total: count ?? 0 };
  }
  if (types.includes("avaliacoes")) {
    const { data } = await supabase
      .from("ticket_evaluations")
      .select("rating")
      .gte("created_at", since);
    const rows = data ?? [];
    const media = rows.length
      ? rows.reduce((a: number, r: any) => a + (Number(r.rating) || 0), 0) / rows.length
      : 0;
    summary.avaliacoes = { total: rows.length, mediaNota: Number(media.toFixed(2)) };
  }
  if (types.includes("notificacoes")) {
    const { data } = await supabase
      .from("in_app_notifications")
      .select("read_at")
      .gte("created_at", since);
    const rows = data ?? [];
    summary.notificacoes = {
      total: rows.length,
      naoLidas: rows.filter((r: any) => !r.read_at).length,
    };
  }
  if (types.includes("anexos")) {
    const { count } = await supabase
      .from("ticket_attachments")
      .select("id", { count: "exact", head: true })
      .gte("created_at", since);
    summary.anexos = { total: count ?? 0 };
  }
  return summary;
}

function summaryToRows(summary: ReportSummary): Array<[string, string]> {
  const rows: Array<[string, string]> = [];
  if (summary.tickets) {
    rows.push(["Chamados — Total", String(summary.tickets.total)]);
    rows.push(["Chamados — Abertos", String(summary.tickets.abertos)]);
    rows.push(["Chamados — Resolvidos", String(summary.tickets.resolvidos)]);
    rows.push(["Chamados — Fechados", String(summary.tickets.fechados)]);
  }
  if (summary.comentarios) rows.push(["Comentários", String(summary.comentarios.total)]);
  if (summary.avaliacoes) {
    rows.push(["Avaliações — Total", String(summary.avaliacoes.total)]);
    rows.push(["Avaliações — Nota média", String(summary.avaliacoes.mediaNota)]);
  }
  if (summary.notificacoes) {
    rows.push(["Notificações — Total", String(summary.notificacoes.total)]);
    rows.push(["Notificações — Não lidas", String(summary.notificacoes.naoLidas)]);
  }
  if (summary.anexos) rows.push(["Anexos", String(summary.anexos.total)]);
  return rows;
}

function generatePdf(opts: {
  title: string;
  periodLabel: string;
  types: DataType[];
  summary: ReportSummary;
}): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const now = new Date().toLocaleString("pt-BR");

  doc.setFontSize(18);
  doc.text(opts.title, 40, 50);
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(`Gerado em: ${now}`, 40, 68);
  doc.text(`Período: ${opts.periodLabel}`, 40, 82);
  doc.text(
    `Tipos: ${opts.types.map((t) => DATA_TYPE_LABELS[t]).join(", ")}`,
    40,
    96,
  );
  doc.setTextColor(0);

  autoTable(doc, {
    startY: 120,
    head: [["Indicador", "Valor"]],
    body: summaryToRows(opts.summary),
    styles: { fontSize: 10, cellPadding: 6 },
    headStyles: { fillColor: [37, 99, 235] },
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(150);
    doc.text(
      `FACOM Chamados — Página ${i} de ${pageCount}`,
      40,
      doc.internal.pageSize.getHeight() - 20,
    );
  }
  return doc;
}

export default function AdminReportsPage() {
  const { user } = useCurrentUser();
  const queryClient = useQueryClient();

  const [period, setPeriod] = useState<Period>("30");
  const [types, setTypes] = useState<DataType[]>([
    "tickets",
    "comentarios",
    "avaliacoes",
  ]);
  const [previewSummary, setPreviewSummary] = useState<ReportSummary | null>(null);
  const [generating, setGenerating] = useState(false);

  const title = useMemo(
    () => `Relatório Consolidado — ${PERIOD_LABELS[period]}`,
    [period],
  );

  const { data: history, isLoading: loadingHistory } = useQuery({
    queryKey: ["report-exports"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("report_exports")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30_000,
  });

  function toggleType(t: DataType) {
    setTypes((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t],
    );
  }

  async function handlePreview() {
    if (types.length === 0) {
      toast.error("Selecione ao menos um tipo de dado.");
      return;
    }
    setGenerating(true);
    try {
      const summary = await buildSummary(Number(period), types);
      setPreviewSummary(summary);
      toast.success("Prévia gerada.");
    } catch (e: any) {
      toast.error(e?.message || "Falha ao gerar prévia.");
    } finally {
      setGenerating(false);
    }
  }

  const saveMutation = useMutation({
    mutationFn: async (summary: ReportSummary) => {
      if (!user) throw new Error("Usuário não autenticado");
      const { error } = await supabase.from("report_exports").insert({
        user_id: user.id,
        title,
        period_days: Number(period),
        data_types: types,
        filters: { period, types },
        summary: summary as any,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["report-exports"] });
    },
  });

  async function handleExport() {
    if (types.length === 0) {
      toast.error("Selecione ao menos um tipo de dado.");
      return;
    }
    setGenerating(true);
    try {
      const summary = previewSummary ?? (await buildSummary(Number(period), types));
      if (!previewSummary) setPreviewSummary(summary);
      const doc = generatePdf({
        title,
        periodLabel: PERIOD_LABELS[period],
        types,
        summary,
      });
      const filename = `relatorio-${period}d-${new Date()
        .toISOString()
        .slice(0, 10)}.pdf`;
      doc.save(filename);
      await saveMutation.mutateAsync(summary);
      toast.success("PDF exportado e registrado no histórico.");
    } catch (e: any) {
      toast.error(e?.message || "Falha ao exportar PDF.");
    } finally {
      setGenerating(false);
    }
  }

  async function handleReexport(item: any) {
    setGenerating(true);
    try {
      const itemTypes = (item.data_types ?? []) as DataType[];
      const itemPeriod = String(item.period_days) as Period;
      const summary = await buildSummary(Number(itemPeriod), itemTypes);
      const doc = generatePdf({
        title: item.title,
        periodLabel: PERIOD_LABELS[itemPeriod] || `${item.period_days} dias`,
        types: itemTypes,
        summary,
      });
      doc.save(
        `relatorio-${item.period_days}d-${new Date()
          .toISOString()
          .slice(0, 10)}.pdf`,
      );
      toast.success("Relatório reexportado.");
    } catch (e: any) {
      toast.error(e?.message || "Falha ao reexportar.");
    } finally {
      setGenerating(false);
    }
  }

  const previewRows = previewSummary ? summaryToRows(previewSummary) : [];

  return (
    <div className="container mx-auto p-6 space-y-6 max-w-6xl">
      <header className="flex items-center gap-3">
        <FileBarChart2 className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Relatórios</h1>
          <p className="text-sm text-muted-foreground">
            Gere relatórios consolidados, visualize em tela e exporte para PDF.
          </p>
        </div>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filtros</CardTitle>
          <CardDescription>
            Escolha o período e os tipos de dados que devem compor o relatório.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-2 max-w-xs">
            <Label>Período</Label>
            <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(PERIOD_LABELS) as Period[]).map((p) => (
                  <SelectItem key={p} value={p}>{PERIOD_LABELS[p]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Tipos de dados</Label>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {(Object.keys(DATA_TYPE_LABELS) as DataType[]).map((t) => (
                <label
                  key={t}
                  className="flex items-center gap-2 rounded-md border border-input p-3 cursor-pointer hover:bg-accent/30 transition"
                >
                  <Checkbox
                    checked={types.includes(t)}
                    onCheckedChange={() => toggleType(t)}
                  />
                  <span className="text-sm font-medium">{DATA_TYPE_LABELS[t]}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <Button onClick={handlePreview} disabled={generating} variant="secondary">
              {generating ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-2" />}
              Gerar prévia
            </Button>
            <Button onClick={handleExport} disabled={generating}>
              {generating ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Download className="h-4 w-4 mr-2" />}
              Exportar PDF
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileText className="h-4 w-4" /> Visualização do relatório
          </CardTitle>
          <CardDescription>{title}</CardDescription>
        </CardHeader>
        <CardContent>
          {!previewSummary ? (
            <p className="text-sm text-muted-foreground py-8 text-center">
              Nenhuma prévia gerada. Clique em <b>Gerar prévia</b> para visualizar antes de exportar.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">{PERIOD_LABELS[period]}</Badge>
                {types.map((t) => (
                  <Badge key={t} variant="outline">{DATA_TYPE_LABELS[t]}</Badge>
                ))}
              </div>
              <Separator />
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Indicador</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {previewRows.map(([k, v]) => (
                    <TableRow key={k}>
                      <TableCell>{k}</TableCell>
                      <TableCell className="text-right font-mono">{v}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4" /> Histórico de exportações
          </CardTitle>
          <CardDescription>
            Reexporte qualquer relatório anterior com os mesmos filtros.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loadingHistory ? (
            <div className="py-6 flex justify-center"><Loader2 className="h-5 w-5 animate-spin" /></div>
          ) : !history || history.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              Nenhum relatório exportado ainda.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Título</TableHead>
                  <TableHead>Período</TableHead>
                  <TableHead>Tipos</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((item: any) => (
                  <TableRow key={item.id}>
                    <TableCell className="whitespace-nowrap">
                      {new Date(item.created_at).toLocaleString("pt-BR")}
                    </TableCell>
                    <TableCell>{item.title}</TableCell>
                    <TableCell>{item.period_days} dias</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {(item.data_types ?? []).map((t: string) => (
                          <Badge key={t} variant="outline" className="text-[10px]">
                            {DATA_TYPE_LABELS[t as DataType] ?? t}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleReexport(item)}
                        disabled={generating}
                      >
                        <Download className="h-3.5 w-3.5 mr-1" /> Reexportar
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
