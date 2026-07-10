import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ShieldAlert, Loader2, Download, FileCheck2, Printer, X } from "lucide-react";
import { LgpdSubnav } from "@/components/admin/LgpdSubnav";


interface DPR {
  id: string; purpose: string; legal_basis: string;
  data_categories: string[]; data_subjects: string[];
  shared_with: string | null; international_transfer: boolean;
  retention_period: string; security_measures: string | null;
  controller: string; dpo_contact: string | null; is_active: boolean;
}
interface DRP {
  id: string; table_name: string; data_type: string;
  retention_days: number; legal_basis: string;
  auto_purge_enabled: boolean; last_purge_at: string | null; is_active: boolean;
}

export default function LgpdReportPage() {
  const { role, loading: userLoading } = useCurrentUser();
  const isAdmin = role === "administrador";
  const [dpr, setDpr] = useState<DPR[]>([]);
  const [drp, setDrp] = useState<DRP[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [reportType, setReportType] = useState<"all" | "processing" | "retention">("all");
  const generatedAt = useMemo(() => new Date().toLocaleString("pt-BR"), [dpr, drp]);

  const inRange = (iso: string | null | undefined) => {
    if (!dateFrom && !dateTo) return true;
    if (!iso) return false;
    const t = new Date(iso).getTime();
    if (dateFrom && t < new Date(dateFrom + "T00:00:00").getTime()) return false;
    if (dateTo && t > new Date(dateTo + "T23:59:59").getTime()) return false;
    return true;
  };

  const filteredDpr = useMemo(
    () => reportType === "retention" ? [] : dpr.filter((r: any) => inRange(r.updated_at)),
    [dpr, dateFrom, dateTo, reportType],
  );
  const filteredDrp = useMemo(
    () => reportType === "processing" ? [] : drp.filter((r) => (!dateFrom && !dateTo) || inRange(r.last_purge_at)),
    [drp, dateFrom, dateTo, reportType],
  );
  const showProcessing = reportType !== "retention";
  const showRetention = reportType !== "processing";


  const load = async () => {
    setLoading(true);
    const [a, b] = await Promise.all([
      supabase.from("data_processing_records" as any).select("*").eq("is_active", true).order("purpose"),
      supabase.from("data_retention_policies" as any).select("*").eq("is_active", true).order("table_name"),
    ]);
    if (a.data) setDpr(a.data as any);
    if (b.data) setDrp(b.data as any);
    setLoading(false);
  };
  useEffect(() => { if (isAdmin) load(); }, [isAdmin]);

  const exportCsv = () => {
    const header = ["Tipo", "Chave", "Detalhe1", "Detalhe2", "Detalhe3"];
    const rows: string[][] = [];
    filteredDpr.forEach((r: any) => rows.push([
      "Tratamento", r.purpose, r.legal_basis, r.data_subjects.join("|"), r.retention_period,
    ]));
    filteredDrp.forEach((r) => rows.push([
      "Retenção", `${r.table_name}/${r.data_type}`, `${r.retention_days} dias`, r.legal_basis,
      r.last_purge_at ? new Date(r.last_purge_at).toISOString() : "nunca",
    ]));
    const esc = (v: string) => `"${String(v).replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
    const csv = [header, ...rows].map((r) => r.map(esc).join(";")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `relatorio-lgpd-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (userLoading) return <div className="flex items-center justify-center p-12"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (!isAdmin) return (
    <div className="p-8"><Card><CardHeader>
      <CardTitle className="flex items-center gap-2"><ShieldAlert className="h-5 w-5" /> Acesso restrito</CardTitle>
      <CardDescription>Área exclusiva para administradores.</CardDescription>
    </CardHeader></Card></div>
  );

  return (
    <div className="p-4 md:p-8 space-y-6 print:p-0">
      <div className="print:hidden"><LgpdSubnav /></div>
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
            <FileCheck2 className="h-7 w-7 text-primary" /> Relatório de Conformidade LGPD
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Resumo das finalidades, políticas e registros disponíveis para auditoria. Gerado em {generatedAt}.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4 mr-2" /> Imprimir</Button>
          <Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4 mr-2" /> Exportar CSV</Button>
        </div>
      </div>

      <Card className="print:hidden">
        <CardHeader>
          <CardTitle>Filtros do relatório</CardTitle>
          <CardDescription>Selecione o período e o tipo para consolidar o relatório.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div className="space-y-1">
            <Label className="text-xs">Data inicial</Label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Data final</Label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Tipo de registro</Label>
            <Select value={reportType} onValueChange={(v) => setReportType(v as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos (Tratamento + Retenção)</SelectItem>
                <SelectItem value="processing">Somente Tratamento (Art. 37)</SelectItem>
                <SelectItem value="retention">Somente Retenção e Expurgo</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {(dateFrom || dateTo || reportType !== "all") && (
            <Button variant="ghost" onClick={() => { setDateFrom(""); setDateTo(""); setReportType("all"); }}>
              <X className="h-4 w-4 mr-1" /> Limpar filtros
            </Button>
          )}
        </CardContent>
      </Card>


      <Card>
        <CardHeader>
          <CardTitle>Resumo</CardTitle>
          <CardDescription>Controlador padrão: FACOM/UFU · Base: LGPD (Lei 13.709/2018)</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Stat label="Registros de tratamento ativos" value={dpr.length} />
          <Stat label="Políticas de retenção ativas" value={drp.length} />
          <Stat label="Com expurgo automático" value={drp.filter((r) => r.auto_purge_enabled).length} />
          <Stat label="Transferência internacional" value={dpr.filter((r) => r.international_transfer).length} />
        </CardContent>
      </Card>

      {showProcessing && (
        <Card>
          <CardHeader>
            <CardTitle>Registros de tratamento (Art. 37)</CardTitle>
            <CardDescription>{filteredDpr.length} de {dpr.length} registros no período selecionado.</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : (
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Finalidade</TableHead><TableHead>Base legal</TableHead>
                  <TableHead>Categorias</TableHead><TableHead>Titulares</TableHead>
                  <TableHead>Retenção</TableHead><TableHead>Intern.</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {filteredDpr.length === 0 && <TableRow><TableCell colSpan={6} className="text-center text-sm text-muted-foreground py-6">Nenhum registro no período.</TableCell></TableRow>}
                  {filteredDpr.map((r: any) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.purpose}</TableCell>
                      <TableCell className="text-xs">{r.legal_basis}</TableCell>
                      <TableCell className="text-xs">{r.data_categories.join(", ")}</TableCell>
                      <TableCell className="text-xs">{r.data_subjects.join(", ")}</TableCell>
                      <TableCell className="text-xs">{r.retention_period}</TableCell>
                      <TableCell>{r.international_transfer ? <Badge variant="destructive">Sim</Badge> : <Badge variant="outline">Não</Badge>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {showRetention && (
        <Card>
          <CardHeader>
            <CardTitle>Políticas de retenção e expurgo</CardTitle>
            <CardDescription>{filteredDrp.length} de {drp.length} políticas no período selecionado.</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Tabela / Tipo</TableHead><TableHead>Retenção</TableHead>
                <TableHead>Base legal</TableHead><TableHead>Auto</TableHead>
                <TableHead>Último expurgo</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {filteredDrp.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-sm text-muted-foreground py-6">Nenhuma política no período.</TableCell></TableRow>}
                {filteredDrp.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="text-xs font-mono">{r.table_name} / {r.data_type}</TableCell>
                    <TableCell className="text-xs">{r.retention_days} dias</TableCell>
                    <TableCell className="text-xs">{r.legal_basis}</TableCell>
                    <TableCell>{r.auto_purge_enabled ? <Badge variant="outline" className="bg-emerald-500/15 text-emerald-600">Sim</Badge> : <Badge variant="outline">Não</Badge>}</TableCell>
                    <TableCell className="text-xs">{r.last_purge_at ? new Date(r.last_purge_at).toLocaleString("pt-BR") : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}


      <Card>
        <CardHeader><CardTitle>Direitos do titular</CardTitle></CardHeader>
        <CardContent className="text-sm space-y-1">
          <p>Os titulares podem solicitar, nos termos do Art. 18 da LGPD:</p>
          <ul className="list-disc pl-6 space-y-1">
            <li>Confirmação da existência de tratamento</li>
            <li>Acesso, correção ou anonimização de seus dados</li>
            <li>Portabilidade e eliminação de dados tratados com consentimento</li>
            <li>Informação sobre compartilhamentos e revogação do consentimento</li>
          </ul>
          <p className="mt-2 text-muted-foreground text-xs">
            Solicitações devem ser encaminhadas ao Encarregado (DPO) indicado em cada registro.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-2xl font-bold">{value}</div>
    </div>
  );
}
