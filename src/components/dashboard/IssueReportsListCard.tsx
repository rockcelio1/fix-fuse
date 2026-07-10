import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import {
  ISSUE_REPORT_STATUS_META,
  type IssueReportRow,
  type IssueReportStatus,
} from "@/hooks/use-issue-report-alerts";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

interface Props {
  rows: IssueReportRow[];
  statusCounts: Record<IssueReportStatus, number>;
  onOpen?: () => void;
}

const STATUS_ORDER: IssueReportStatus[] = [
  "novo",
  "em_analise",
  "aguardando_informacao",
  "corrigido",
  "rejeitado",
  "arquivado",
];

const PAGE_SIZE = 8;

export function IssueReportsListCard({ rows, statusCounts, onOpen }: Props) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<IssueReportStatus | "all">("all");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (r.title ?? "").toLowerCase().includes(q) ||
        (r.reporter_name ?? "").toLowerCase().includes(q) ||
        (r.reporter_email ?? "").toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q)
      );
    });
  }, [rows, query, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const openReport = () => {
    onOpen?.();
    navigate("/admin/issue-reports");
  };

  return (
    <Card className="glass-card border-none shadow-[0_20px_50px_rgba(0,0,0,0.1)]">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="text-sm font-black uppercase tracking-wider">
          Relatórios de problema
        </CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 opacity-60" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por título, autor, e-mail…"
              className="h-8 w-56 pl-7 text-xs"
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setStatusFilter("all");
              setPage(1);
            }}
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide leading-none transition ${
              statusFilter === "all"
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-foreground/70 hover:bg-muted/70"
            }`}
          >
            Todos {rows.length}
          </button>
          {STATUS_ORDER.filter((s) => (statusCounts[s] ?? 0) > 0).map((s) => {
            const meta = ISSUE_REPORT_STATUS_META[s];
            const active = statusFilter === s;
            return (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setStatusFilter(s);
                  setPage(1);
                }}
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide leading-none text-white transition ${meta.cls} ${
                  active ? "ring-2 ring-offset-1 ring-foreground/40" : "opacity-80 hover:opacity-100"
                }`}
              >
                {meta.label} {statusCounts[s]}
              </button>
            );
          })}
        </div>

        <div className="divide-y rounded-lg border">
          {pageRows.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-muted-foreground">
              Nenhum relatório encontrado.
            </div>
          ) : (
            pageRows.map((r) => {
              const meta =
                ISSUE_REPORT_STATUS_META[r.status as IssueReportStatus] ??
                ISSUE_REPORT_STATUS_META.novo;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={openReport}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-muted/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">
                      {r.title || "(Sem título)"}
                    </div>
                    <div className="truncate text-[11px] text-muted-foreground">
                      {r.reporter_name || r.reporter_email || "Autor desconhecido"} ·{" "}
                      {format(new Date(r.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide leading-none text-white ${meta.cls}`}
                  >
                    {meta.label}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span>
            {filtered.length === 0
              ? "0 resultados"
              : `Mostrando ${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(
                  currentPage * PAGE_SIZE,
                  filtered.length,
                )} de ${filtered.length}`}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="px-1 font-semibold">
              {currentPage}/{totalPages}
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
