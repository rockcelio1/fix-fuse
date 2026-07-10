import { useEffect, useId, useMemo, useRef, useState } from "react";
import ReactECharts from "echarts-for-react";
import "echarts-gl";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Loader2, Search, Download, FileJson } from "lucide-react";

type ChartKind = "bar3d" | "pie3d" | "line3d";

interface Chart3DProps {
  kind: ChartKind;
  data: Array<{ name: string; value: number; color?: string }>;
  colors?: string[];
  height?: number | string;
  autoRotateSpeed?: number;
  /**
   * Tempo (ms) que o usuário precisa manter o botão do mouse pressionado
   * sobre o gráfico para liberar zoom e rotação. Padrão: 10000 (10s).
   */
  zoomUnlockHoldMs?: number;
  /** Título exibido na tela de detalhes (pop-up). */
  title?: string;
  /**
   * Se preenchido, abre diretamente o segundo pop-up (detalhe) com o item
   * cujo `name` coincida. O botão Voltar continuará empilhando o histórico.
   */
  initialDetailName?: string;
}


const DEFAULT_COLORS = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#06b6d4",
  "#ec4899",
];

const TOOLTIP_STYLE = {
  backgroundColor: "rgba(15, 23, 42, 0.95)",
  borderColor: "rgba(59, 130, 246, 0.6)",
  borderWidth: 1,
  padding: 12,
  textStyle: {
    color: "#f8fafc",
    fontSize: 13,
    fontWeight: 700 as const,
  },
  extraCssText: "box-shadow: 0 10px 30px rgba(0,0,0,0.35); border-radius: 10px;",
};

/**
 * Constrói a option do ECharts. `zoomUnlocked` habilita rotação/zoom do 3D.
 * `interactive` habilita cursor pointer nas séries (para clique na tela de detalhes).
 */
function buildOption(
  kind: ChartKind,
  data: Chart3DProps["data"],
  colors: string[],
  zoomUnlocked: boolean,
  detailed: boolean = false,
) {
  const viewControl = {
    autoRotate: false,
    distance: 210,
    alpha: 25,
    beta: 25,
    rotateSensitivity: zoomUnlocked ? 1 : 0,
    zoomSensitivity: zoomUnlocked ? 1 : 0,
    panSensitivity: 0,
  };

  if (kind === "pie3d") {
    return {
      tooltip: {
        trigger: "item",
        confine: true,
        formatter: (p: any) =>
          `<div style="font-weight:800">${p.name}</div>` +
          `<div>Quantidade: <b>${p.value}</b></div>` +
          `<div>Participação: <b>${p.percent}%</b></div>`,
        ...TOOLTIP_STYLE,
      },
      legend: detailed
        ? {
            show: true,
            bottom: 0,
            type: "scroll",
            icon: "circle",
            textStyle: { fontSize: 12, fontWeight: 700 },
          }
        : { show: false },
      series: [
        {
          type: "pie",
          radius: detailed ? ["40%", "70%"] : ["38%", "72%"],
          center: ["50%", detailed ? "46%" : "50%"],
          avoidLabelOverlap: true,
          itemStyle: {
            borderRadius: 8,
            borderColor: "rgba(255,255,255,0.85)",
            borderWidth: 2,
            shadowBlur: 18,
            shadowColor: "rgba(0,0,0,0.3)",
          },
          label: detailed
            ? {
                show: true,
                formatter: "{b}\n{c} ({d}%)",
                fontWeight: 800,
                fontSize: 12,
              }
            : { show: false },
          labelLine: { show: detailed, length: 12, length2: 10 },
          emphasis: {
            focus: "self",
            scale: true,
            scaleSize: 10,
            label: detailed ? { show: true, fontSize: 14, fontWeight: 900 } : { show: false },
            itemStyle: { shadowBlur: 30, shadowColor: "rgba(0,0,0,0.5)" },
          },
          data: data.map((d, i) => ({
            name: d.name,
            value: d.value,
            itemStyle: { color: d.color || colors[i % colors.length] },
          })),
        },
      ],
    };
  }

  const categories = data.map((d) => d.name);
  const values = data.map((d, i) => ({
    value: [i, 0, d.value],
    itemStyle: { color: d.color || colors[i % colors.length] },
  }));

  const commonAxis = {
    axisLabel: detailed
      ? { show: true, fontSize: 12, fontWeight: 700 }
      : { show: false },
    nameTextStyle: { fontWeight: 800 },
    axisTick: { show: detailed },
  };

  const commonTooltip = {
    confine: true,
    formatter: (p: any) => {
      const idx = Array.isArray(p.value) ? p.value[0] : p.dataIndex;
      const v = Array.isArray(p.value) ? p.value[2] : p.value;
      const name = categories[idx] ?? p.name;
      return `<div style="font-weight:800">${name}</div><div>Valor: <b>${v}</b></div>`;
    },
    ...TOOLTIP_STYLE,
  };

  const barLabel = detailed
    ? {
        show: true,
        formatter: (p: any) => `${p.value[2]}`,
        fontWeight: 800,
        fontSize: 13,
        textBorderColor: "#fff",
        textBorderWidth: 2,
      }
    : { show: false };

  if (kind === "line3d") {
    return {
      tooltip: commonTooltip,
      grid3D: {
        boxWidth: 220,
        boxDepth: 60,
        viewControl,
        light: { main: { intensity: 1.2, shadow: true }, ambient: { intensity: 0.5 } },
      },
      xAxis3D: { type: "category", data: categories, ...commonAxis },
      yAxis3D: { type: "category", data: ["série"], ...commonAxis },
      zAxis3D: { type: "value", ...commonAxis },
      series: [
        { type: "line3D", data: data.map((d, i) => [i, 0, d.value]), lineStyle: { width: 6, color: colors[0] } },
        { type: "bar3D", data: values, bevelSize: 0.3, shading: "realistic", itemStyle: { opacity: 0.85 }, label: barLabel },
      ],
    };
  }

  return {
    tooltip: commonTooltip,
    grid3D: {
      boxWidth: 220,
      boxDepth: 60,
      viewControl,
      light: {
        main: { intensity: 1.2, shadow: true, shadowQuality: "medium" },
        ambient: { intensity: 0.5 },
      },
    },
    xAxis3D: { type: "category", data: categories, ...commonAxis },
    yAxis3D: { type: "category", data: ["série"], ...commonAxis },
    zAxis3D: { type: "value", ...commonAxis },
    series: [
      {
        type: "bar3D",
        data: values,
        shading: "realistic",
        bevelSize: 0.3,
        bevelSmoothness: 4,
        itemStyle: { opacity: 0.95 },
        label: barLabel,
        emphasis: {
          label: detailed ? { show: true, fontWeight: 900, fontSize: 15 } : { show: false },
          itemStyle: { color: "#facc15" },
        },
      },
    ],
  };
}


/**
 * Gráfico 3D reutilizável.
 *
 * Interações:
 * - Clique curto no gráfico: abre pop-up ampliado com todos os dados.
 * - Segurar o botão do mouse por `zoomUnlockHoldMs` (padrão 10s): libera zoom/rotação in-place.
 * - No pop-up ampliado, clicar em um ponto/barra/fatia abre um segundo pop-up com detalhes do dado.
 * - Botão "Voltar" ou clique fora fecha os pop-ups.
 */
export function Chart3D({
  kind,
  data,
  colors = DEFAULT_COLORS,
  height = 320,
  autoRotateSpeed: _autoRotateSpeed = 0,
  zoomUnlockHoldMs = 10000,
  title = "Detalhes do gráfico",
  initialDetailName,
}: Chart3DProps) {
  const [zoomUnlocked, setZoomUnlocked] = useState(false);
  const [openBig, setOpenBig] = useState(false);
  const [detail, setDetail] = useState<{ name: string; value: number; color?: string; percent?: number } | null>(null);
  const [bigLoading, setBigLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [navStack, setNavStack] = useState<Array<"big" | "detail">>([]);
  const [announcement, setAnnouncement] = useState("");
  const [focusedRow, setFocusedRow] = useState(0);
  const [search, setSearch] = useState("");
  const [minValue, setMinValue] = useState<string>("");

  const holdTimer = useRef<number | null>(null);
  const pressStart = useRef<number>(0);
  const suppressClick = useRef<boolean>(false);
  const openerRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Array<HTMLElement | null>>([]);
  const bigDescId = useId();
  const detailDescId = useId();

  const announce = (msg: string) => {
    // limpa antes para forçar re-anúncio de mensagens iguais
    setAnnouncement("");
    window.setTimeout(() => setAnnouncement(msg), 30);
  };


  useEffect(() => () => {
    if (holdTimer.current) window.clearTimeout(holdTimer.current);
  }, []);

  // Anuncia mudança de seleção dentro da lista do pop-up ampliado
  const firstAnnounce = useRef(true);
  useEffect(() => {
    if (!openBig) { firstAnnounce.current = true; return; }
    if (firstAnnounce.current) { firstAnnounce.current = false; return; }
    const item = data[focusedRow];
    if (!item) return;
    const pct = total > 0 ? (item.value / total) * 100 : 0;
    announce(`Selecionado ${item.name}. Valor ${item.value}. ${pct.toFixed(1)} por cento do total.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusedRow, openBig]);


  const clearHold = () => {
    if (holdTimer.current) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    pressStart.current = Date.now();
    suppressClick.current = false;
    clearHold();
    holdTimer.current = window.setTimeout(() => {
      setZoomUnlocked(true);
      suppressClick.current = true; // não abrir pop-up após hold completo
    }, zoomUnlockHoldMs);
  };

  const handleMouseUp = () => {
    clearHold();
  };

  const handleMouseLeave = () => {
    clearHold();
    setZoomUnlocked(false);
  };

  const openBigPopup = () => {
    setBigLoading(true);
    setOpenBig(true);
    setFocusedRow(0);
    setNavStack((s) => [...s, "big"]);
    announce(
      `Gráfico ${title} ampliado. Use as setas para cima e para baixo para navegar entre os itens e Enter para ver detalhes. Pressione Esc para fechar.`,
    );
    window.setTimeout(() => setBigLoading(false), 900);
  };

  const openDetailPopup = (item: { name: string; value: number; color?: string; percent?: number }) => {
    setDetailLoading(true);
    setDetail(item);
    setNavStack((s) => [...s, "detail"]);
    announce(
      `Detalhes de ${item.name}. Valor ${item.value}. Participação ${item.percent?.toFixed(1) ?? "0"} por cento. Pressione Esc ou Voltar para retornar.`,
    );
    window.setTimeout(() => setDetailLoading(false), 350);
  };

  const goBack = () => {
    setNavStack((s) => {
      const next = s.slice(0, -1);
      const top = next[next.length - 1];
      if (top === "big") {
        setDetail(null);
      } else if (!top) {
        setDetail(null);
        setOpenBig(false);
      }
      return next;
    });
  };

  const handleClick = (e: React.MouseEvent) => {
    // impede que Cards com onClick de navegação sejam disparados por engano.
    e.stopPropagation();
    const held = Date.now() - pressStart.current;
    if (suppressClick.current || held >= zoomUnlockHoldMs || zoomUnlocked) return;
    openBigPopup();
  };

  const option = useMemo(
    () => buildOption(kind, data, colors, zoomUnlocked),
    [kind, data, colors, zoomUnlocked],
  );

  const bigOption = useMemo(
    () => buildOption(kind, data, colors, true, true),
    [kind, data, colors],
  );

  const total = useMemo(() => data.reduce((s, d) => s + (Number(d.value) || 0), 0), [data]);

  const filteredData = useMemo(() => {
    const q = search.trim().toLowerCase();
    const min = minValue.trim() === "" ? null : Number(minValue);
    return data.filter((d) => {
      const okName = q === "" || d.name.toLowerCase().includes(q);
      const okMin = min === null || Number.isNaN(min) || Number(d.value) >= min;
      return okName && okMin;
    });
  }, [data, search, minValue]);

  const slugify = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "grafico";

  const downloadBlob = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const buildRows = (items: Chart3DProps["data"]) =>
    items.map((d, i) => ({
      name: d.name,
      value: d.value,
      percent: total > 0 ? +(d.value / total * 100).toFixed(2) : 0,
      color: d.color || colors[i % colors.length],
    }));

  const exportCSV = (items: Chart3DProps["data"], suffix = "") => {
    const rows = buildRows(items);
    const header = "Nome;Valor;Percentual (%);Cor";
    const body = rows
      .map((r) => `"${r.name.replace(/"/g, '""')}";${r.value};${r.percent};${r.color}`)
      .join("\n");
    const csv = "\ufeff" + header + "\n" + body;
    downloadBlob(csv, `${slugify(title)}${suffix}.csv`, "text/csv;charset=utf-8");
    announce("Arquivo CSV exportado.");
  };

  const exportJSON = (items: Chart3DProps["data"], suffix = "") => {
    const payload = { title, total, generatedAt: new Date().toISOString(), items: buildRows(items) };
    downloadBlob(JSON.stringify(payload, null, 2), `${slugify(title)}${suffix}.json`, "application/json");
    announce("Arquivo JSON exportado.");
  };

  const detailFromItem = (item: { name: string; value: number; color?: string }, idx: number) => ({
    name: item.name,
    value: item.value,
    color: item.color || colors[idx % colors.length],
    percent: total > 0 ? (item.value / total) * 100 : 0,
  });

  // Abertura direta do 2º pop-up quando `initialDetailName` é informado.
  useEffect(() => {
    if (!initialDetailName) return;
    const idx = data.findIndex((d) => d.name === initialDetailName);
    if (idx < 0) return;
    openBigPopup();
    openDetailPopup(detailFromItem(data[idx], idx));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDetailName]);

  const onBigChartEvents = useMemo(
    () => ({
      click: (params: any) => {
        const idx = Array.isArray(params?.value) ? params.value[0] : params?.dataIndex;
        const item = data[idx] ?? data.find((d) => d.name === params?.name);
        if (!item) return;
        openDetailPopup(detailFromItem(item, idx ?? 0));
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, colors, total],
  );


  return (
    <>
      {/* Região aria-live para leitores de tela */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>

      <div
        ref={openerRef}
        data-testid="chart3d-trigger"
        data-chart-title={title}
        role="button"
        tabIndex={0}
        aria-label={`${title}. Atalhos: Enter ou Espaço abrem o gráfico ampliado. No pop-up: setas ↑/↓ navegam entre itens, Enter abre detalhes e Esc fecha. Segure o botão do mouse por 10 segundos para liberar o zoom.`}
        aria-haspopup="dialog"
        aria-expanded={openBig}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openBigPopup();
          }
        }}
        className="rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        style={{ width: "100%", height: "100%", position: "relative", cursor: "pointer", userSelect: "none" }}
        title={
          zoomUnlocked
            ? "Zoom liberado — use a roda do mouse"
            : "Clique para ampliar • segure o mouse por 10s para liberar o zoom"
        }
      >
        <ReactECharts
          option={option}
          style={{ height, width: "100%" }}
          notMerge
          lazyUpdate
          opts={{ renderer: "canvas" }}
        />
        {!zoomUnlocked && (
          <div
            className="absolute bottom-1.5 right-2.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground bg-background/70 backdrop-blur px-2 py-0.5 rounded-full pointer-events-none border"
          >
            Clique p/ ampliar • segure 10s p/ zoom
          </div>
        )}
      </div>

      {/* Pop-up ampliado com todos os dados */}
      <Dialog
        open={openBig}
        onOpenChange={(o) => {
          setOpenBig(o);
          if (!o) {
            setDetail(null);
            setNavStack([]);
            setBigLoading(false);
            announce("Gráfico ampliado fechado.");
            // Restaura o foco para o elemento que abriu o pop-up
            window.setTimeout(() => openerRef.current?.focus(), 0);
          }
        }}
      >
        <DialogContent
          data-testid="chart3d-big-dialog"
          className="w-screen h-screen max-w-none rounded-none sm:w-[95vw] sm:h-[95vh] sm:max-w-[95vw] lg:max-w-[92vw] xl:max-w-[1500px] sm:max-h-[95vh] p-0 overflow-hidden border-none shadow-2xl sm:rounded-2xl bg-gradient-to-br from-background via-background to-primary/5 flex flex-col data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-90 data-[state=closed]:zoom-out-95 data-[state=open]:slide-in-from-bottom-8 data-[state=open]:duration-500 data-[state=closed]:duration-200"
          aria-describedby={bigDescId}
        >
          <div className="relative">
            {/* faixa decorativa */}
            <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-r from-primary/20 via-primary/5 to-transparent pointer-events-none" />
            <div className="relative px-4 sm:px-8 pt-6 pb-4">
              <DialogHeader className="text-left">
                <DialogTitle className="text-2xl sm:text-3xl font-black tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text">
                  {title}
                </DialogTitle>
                <DialogDescription id={bigDescId} className="text-sm">
                  Atalhos: ↑/↓ navegam entre itens • Enter/Espaço abre detalhes • Esc fecha
                </DialogDescription>
              </DialogHeader>

              {/* KPIs rápidos */}
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
                <div className="rounded-xl border bg-card/70 backdrop-blur px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">Total</p>
                  <p className="text-lg sm:text-xl font-black">{total}</p>
                </div>
                <div className="rounded-xl border bg-card/70 backdrop-blur px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">Itens</p>
                  <p className="text-lg sm:text-xl font-black">{data.length}</p>
                </div>
                <div className="rounded-xl border bg-card/70 backdrop-blur px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">Maior</p>
                  <p className="text-lg sm:text-xl font-black truncate">
                    {data.reduce((a, b) => (b.value > a.value ? b : a), data[0] ?? { name: "-", value: 0 }).name}
                  </p>
                </div>
                <div className="rounded-xl border bg-card/70 backdrop-blur px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">Média</p>
                  <p className="text-lg sm:text-xl font-black">
                    {data.length ? (total / data.length).toFixed(1) : "0"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-7 gap-4 px-4 sm:px-8 pb-4 flex-1 min-h-0">
            <div
              className="lg:col-span-5 relative rounded-2xl border bg-card/40 backdrop-blur overflow-hidden min-h-[50vh] lg:min-h-0 lg:h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-busy={bigLoading}
              tabIndex={0}
              aria-label={`Gráfico ${title}. Use Tab para acessar a lista de itens.`}
            >
              {bigLoading && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-background/70 backdrop-blur-sm">
                  <Skeleton className="absolute inset-0" />
                  <Loader2 className="h-8 w-8 animate-spin text-primary relative" aria-hidden />
                  <span className="text-sm font-medium text-muted-foreground relative">Carregando gráfico…</span>
                </div>
              )}
              <ReactECharts
                option={bigOption}
                style={{ height: "100%", width: "100%" }}
                notMerge
                lazyUpdate
                opts={{ renderer: "canvas" }}
                onEvents={onBigChartEvents}
                onChartReady={() => setBigLoading(false)}
              />
            </div>

            <div className="lg:col-span-2 rounded-2xl border bg-card/60 backdrop-blur overflow-hidden flex flex-col min-h-0 lg:h-full">

              <div className="px-4 py-3 border-b bg-muted/50 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Distribuição {filteredData.length !== data.length ? `(${filteredData.length}/${data.length})` : "completa"}
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                    <Input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Buscar por nome…"
                      aria-label="Buscar item por nome"
                      className="h-8 pl-8 text-sm"
                    />
                  </div>
                  <Input
                    type="number"
                    value={minValue}
                    onChange={(e) => setMinValue(e.target.value)}
                    placeholder="Valor mín."
                    aria-label="Filtrar por valor mínimo"
                    className="h-8 text-sm sm:w-28"
                    inputMode="numeric"
                  />
                </div>
              </div>
              <div className="overflow-auto flex-1">
                {bigLoading ? (
                  <div className="p-3 space-y-2">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <Skeleton key={i} className="h-10 w-full" />
                    ))}
                  </div>
                ) : filteredData.length === 0 ? (
                  <div className="p-6 text-center text-sm text-muted-foreground">
                    Nenhum item corresponde aos filtros.
                  </div>
                ) : (
                  <ul
                    role="listbox"
                    aria-label={`Itens de ${title}`}
                    aria-activedescendant={`chart3d-row-${focusedRow}`}
                    className="divide-y"
                  >
                    {filteredData.map((d, i) => {
                      const pct = total > 0 ? (d.value / total) * 100 : 0;
                      const color = d.color || colors[i % colors.length];
                      const open = () => openDetailPopup({ name: d.name, value: d.value, color, percent: pct });
                      const focusRow = (idx: number) => {
                        const clamped = Math.max(0, Math.min(filteredData.length - 1, idx));
                        setFocusedRow(clamped);
                        rowRefs.current[clamped]?.focus();
                      };
                      const selected = i === focusedRow;
                      return (
                        <li
                          key={`${d.name}-${i}`}
                          id={`chart3d-row-${i}`}
                          ref={(el) => { rowRefs.current[i] = el; }}
                          tabIndex={selected ? 0 : -1}
                          role="option"
                          aria-selected={selected}
                          aria-label={`${d.name}: ${d.value}, ${pct.toFixed(1)} por cento. Enter para abrir detalhes.`}
                          aria-describedby={bigDescId}
                          className={`group px-4 py-3 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset transition-colors ${selected ? "bg-accent/50" : "hover:bg-accent/30"}`}
                          onFocus={() => setFocusedRow(i)}
                          onClick={open}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); }
                            else if (e.key === "ArrowDown") { e.preventDefault(); focusRow(i + 1); }
                            else if (e.key === "ArrowUp") { e.preventDefault(); focusRow(i - 1); }
                            else if (e.key === "Home") { e.preventDefault(); focusRow(0); }
                            else if (e.key === "End") { e.preventDefault(); focusRow(filteredData.length - 1); }
                          }}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="h-3 w-3 rounded-full shrink-0 ring-2 ring-background shadow"
                                style={{ backgroundColor: color }}
                                aria-hidden
                              />
                              <span className="text-sm font-bold truncate">{d.name}</span>
                            </div>
                            <div className="flex items-baseline gap-2 shrink-0">
                              <span className="text-sm font-black">{d.value}</span>
                              <span className="text-xs font-semibold text-muted-foreground tabular-nums">{pct.toFixed(1)}%</span>
                            </div>
                          </div>
                          {/* Barra de progresso */}
                          <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{ width: `${pct}%`, backgroundColor: color }}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="px-4 sm:px-8 py-4 border-t bg-muted/30 flex-col-reverse sm:flex-row sm:justify-between gap-2">
            <Button variant="outline" onClick={goBack} className="w-full sm:w-auto">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Voltar
            </Button>
            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
              <Button
                variant="secondary"
                onClick={() => exportCSV(filteredData)}
                disabled={filteredData.length === 0}
                aria-label="Exportar dados exibidos em CSV"
                className="w-full sm:w-auto"
              >
                <Download className="h-4 w-4 mr-2" />
                Exportar CSV
              </Button>
              <Button
                variant="secondary"
                onClick={() => exportJSON(filteredData)}
                disabled={filteredData.length === 0}
                aria-label="Exportar dados exibidos em JSON"
                className="w-full sm:w-auto"
              >
                <FileJson className="h-4 w-4 mr-2" />
                Exportar JSON
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* Pop-up de detalhe do item clicado */}
      <Dialog
        open={!!detail}
        onOpenChange={(o) => {
          if (!o) {
            const name = detail?.name;
            setDetail(null);
            setNavStack((s) => (s[s.length - 1] === "detail" ? s.slice(0, -1) : s));
            announce(`Detalhes de ${name ?? "item"} fechados.`);
            // Restaura o foco: se o pop-up ampliado ainda estiver aberto,
            // volta para a linha selecionada; senão, para o gráfico original.
            window.setTimeout(() => {
              if (openBig) {
                rowRefs.current[focusedRow]?.focus();
              } else {
                openerRef.current?.focus();
              }
            }, 0);
          }
        }}
      >
        <DialogContent
          data-testid="chart3d-detail-dialog"
          className="max-w-lg w-[95vw] p-0 overflow-hidden border-none shadow-2xl sm:rounded-2xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95 data-[state=open]:slide-in-from-top-4 data-[state=open]:duration-400"
          aria-describedby={detailDescId}
        >
          {/* Cabeçalho colorido */}
          <div
            className="relative px-5 sm:px-6 pt-6 pb-8 text-white"
            style={{
              background: detail?.color
                ? `linear-gradient(135deg, ${detail.color} 0%, ${detail.color}cc 60%, ${detail.color}88 100%)`
                : "linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary) / 0.7))",
            }}
          >
            <div className="absolute inset-0 opacity-20 pointer-events-none" style={{
              background: "radial-gradient(circle at 30% 20%, rgba(255,255,255,0.5), transparent 60%)",
            }} />
            <DialogHeader className="relative text-left">
              <p className="text-[10px] uppercase tracking-widest font-bold opacity-80">Detalhe do item</p>
              <DialogTitle className="text-2xl sm:text-3xl font-black tracking-tight text-white drop-shadow-sm">
                {detailLoading ? "Carregando…" : detail?.name}
              </DialogTitle>
              <DialogDescription id={detailDescId} className="text-white/90">
                Pressione Esc ou clique em Voltar para retornar ao gráfico.
              </DialogDescription>
            </DialogHeader>

            {!detailLoading && detail && (
              <div className="relative mt-4 flex items-end gap-3">
                <span className="text-5xl sm:text-6xl font-black leading-none drop-shadow">{detail.value}</span>
                <span className="pb-1 text-sm font-bold opacity-90">
                  {detail.percent?.toFixed(1)}% do total
                </span>
              </div>
            )}
          </div>

          <div className="px-5 sm:px-6 py-5" aria-busy={detailLoading}>
            {detailLoading ? (
              <div className="flex flex-col items-center justify-center py-4 gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden />
                <span className="text-muted-foreground text-sm">Buscando detalhes…</span>
                <div className="w-full space-y-2 pt-2">
                  <Skeleton className="h-5 w-full" />
                  <Skeleton className="h-5 w-full" />
                  <Skeleton className="h-5 w-2/3" />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Barra de participação */}
                <div>
                  <div className="flex justify-between text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                    <span>Participação</span>
                    <span className="tabular-nums">{detail?.percent?.toFixed(2)}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${detail?.percent ?? 0}%`,
                        backgroundColor: detail?.color ?? "hsl(var(--primary))",
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="rounded-xl border bg-card px-3 py-2.5">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">Valor</p>
                    <p className="text-xl font-black">{detail?.value}</p>
                  </div>
                  <div className="rounded-xl border bg-card px-3 py-2.5">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">Total do gráfico</p>
                    <p className="text-xl font-black">{total}</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="px-5 sm:px-6 py-4 border-t bg-muted/30 flex-col-reverse sm:flex-row sm:justify-between gap-2">
            <Button variant="outline" onClick={goBack} className="w-full sm:w-auto">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Voltar
            </Button>
            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
              <Button
                variant="secondary"
                onClick={() => detail && exportCSV([detail], `-${slugify(detail.name)}`)}
                disabled={!detail}
                aria-label="Exportar item em CSV"
                className="w-full sm:w-auto"
              >
                <Download className="h-4 w-4 mr-2" />
                CSV
              </Button>
              <Button
                variant="secondary"
                onClick={() => detail && exportJSON([detail], `-${slugify(detail.name)}`)}
                disabled={!detail}
                aria-label="Exportar item em JSON"
                className="w-full sm:w-auto"
              >
                <FileJson className="h-4 w-4 mr-2" />
                JSON
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </>
  );
}
