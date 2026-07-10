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
import { ArrowLeft, Loader2 } from "lucide-react";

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

  const holdTimer = useRef<number | null>(null);
  const pressStart = useRef<number>(0);
  const suppressClick = useRef<boolean>(false);
  const openerRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Array<HTMLTableRowElement | null>>([]);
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
        role="button"
        tabIndex={0}
        aria-label={`${title}. Enter ou Espaço para ampliar. Segure o botão do mouse por 10 segundos para liberar zoom.`}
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
            style={{
              position: "absolute",
              bottom: 6,
              right: 10,
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: 0.5,
              textTransform: "uppercase",
              color: "rgba(15,23,42,0.55)",
              background: "rgba(255,255,255,0.7)",
              padding: "2px 8px",
              borderRadius: 999,
              pointerEvents: "none",
            }}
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
        <DialogContent className="max-w-5xl w-[95vw]" aria-describedby={bigDescId}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription id={bigDescId}>
              Atalhos: setas ↑/↓ movem entre itens, Enter ou Espaço abre o detalhe, Esc fecha, Tab move entre controles.
            </DialogDescription>
          </DialogHeader>

          <div style={{ width: "100%", height: 480, position: "relative" }} aria-busy={bigLoading}>
            {bigLoading && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-background/60 backdrop-blur-sm rounded-md">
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

          <div className="max-h-56 overflow-auto rounded-md border">
            {bigLoading ? (
              <div className="p-3 space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-6 w-full" />
                ))}
              </div>
            ) : (
              <table
                className="w-full text-sm"
                role="listbox"
                aria-label={`Itens de ${title}`}
                aria-activedescendant={`chart3d-row-${focusedRow}`}
              >
                <thead className="bg-muted sticky top-0">
                  <tr>
                    <th className="text-left px-3 py-2 font-bold">Item</th>
                    <th className="text-right px-3 py-2 font-bold">Valor</th>
                    <th className="text-right px-3 py-2 font-bold">%</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((d, i) => {
                    const pct = total > 0 ? (d.value / total) * 100 : 0;
                    const color = d.color || colors[i % colors.length];
                    const open = () => openDetailPopup({ name: d.name, value: d.value, color, percent: pct });
                    const focusRow = (idx: number) => {
                      const clamped = Math.max(0, Math.min(data.length - 1, idx));
                      setFocusedRow(clamped);
                      rowRefs.current[clamped]?.focus();
                    };
                    return (
                      <tr
                        key={`${d.name}-${i}`}
                        id={`chart3d-row-${i}`}
                        ref={(el) => { rowRefs.current[i] = el; }}
                        tabIndex={i === focusedRow ? 0 : -1}
                        role="option"
                        aria-selected={i === focusedRow}
                        aria-label={`${d.name}: ${d.value}, ${pct.toFixed(1)} por cento. Enter para abrir detalhes.`}
                        aria-describedby={bigDescId}
                        className="border-t hover:bg-accent/40 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 aria-selected:bg-accent/30"
                        onFocus={() => setFocusedRow(i)}
                        onClick={open}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            open();
                          } else if (e.key === "ArrowDown") {
                            e.preventDefault();
                            focusRow(i + 1);
                          } else if (e.key === "ArrowUp") {
                            e.preventDefault();
                            focusRow(i - 1);
                          } else if (e.key === "Home") {
                            e.preventDefault();
                            focusRow(0);
                          } else if (e.key === "End") {
                            e.preventDefault();
                            focusRow(data.length - 1);
                          }
                        }}
                      >
                        <td className="px-3 py-2 flex items-center gap-2">
                          <span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: color }} aria-hidden />
                          {d.name}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold">{d.value}</td>
                        <td className="px-3 py-2 text-right">{pct.toFixed(1)}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={goBack}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Voltar
            </Button>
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
        <DialogContent className="max-w-md" aria-describedby={detailDescId}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {detail?.color && (
                <span className="inline-block h-4 w-4 rounded-full" style={{ backgroundColor: detail.color }} aria-hidden />
              )}
              {detailLoading ? "Carregando…" : detail?.name}
            </DialogTitle>
            <DialogDescription id={detailDescId}>
              Detalhes do dado selecionado. Pressione Esc ou clique em Voltar para retornar ao gráfico ampliado.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 text-sm" aria-busy={detailLoading}>
            {detailLoading ? (
              <div className="flex flex-col items-center justify-center py-8 gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden />
                <span className="text-muted-foreground">Buscando detalhes…</span>
                <div className="w-full space-y-2 pt-2">
                  <Skeleton className="h-5 w-full" />
                  <Skeleton className="h-5 w-full" />
                  <Skeleton className="h-5 w-2/3" />
                </div>
              </div>
            ) : (
              <>
                <div className="flex justify-between border-b py-2">
                  <span className="text-muted-foreground">Valor</span>
                  <span className="font-bold">{detail?.value}</span>
                </div>
                <div className="flex justify-between border-b py-2">
                  <span className="text-muted-foreground">Participação</span>
                  <span className="font-bold">{detail?.percent?.toFixed(2)}%</span>
                </div>
                <div className="flex justify-between border-b py-2">
                  <span className="text-muted-foreground">Total do gráfico</span>
                  <span className="font-bold">{total}</span>
                </div>
              </>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={goBack}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Voltar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
