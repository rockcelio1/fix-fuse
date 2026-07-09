import { useEffect, useMemo, useRef, useState } from "react";
import ReactECharts from "echarts-for-react";
import "echarts-gl";

type ChartKind = "bar3d" | "pie3d" | "line3d";

interface Chart3DProps {
  kind: ChartKind;
  data: Array<{ name: string; value: number; color?: string }>;
  colors?: string[];
  height?: number | string;
  autoRotateSpeed?: number;
  /**
   * Tempo (ms) que o mouse precisa permanecer sobre o gráfico para liberar o zoom.
   * Padrão: 5000 (5s). O gráfico permanece fixo até esse tempo.
   */
  zoomUnlockDelayMs?: number;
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
 * Componente reutilizável de gráficos 3D com legendas visíveis, tooltip nítido
 * e zoom bloqueado por padrão. O usuário precisa manter o mouse sobre o gráfico
 * por `zoomUnlockDelayMs` (padrão 5s) para liberar zoom e rotação.
 */
export function Chart3D({
  kind,
  data,
  colors = DEFAULT_COLORS,
  height = 320,
  autoRotateSpeed: _autoRotateSpeed = 0,
  zoomUnlockDelayMs = 5000,
}: Chart3DProps) {
  const [zoomUnlocked, setZoomUnlocked] = useState(false);
  const hoverTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
  }, []);

  const handleMouseEnter = () => {
    if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setZoomUnlocked(true), zoomUnlockDelayMs);
  };

  const handleMouseLeave = () => {
    if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
    setZoomUnlocked(false);
  };

  const option = useMemo(() => {
    // viewControl bloqueado: sem rotação nem zoom até liberar.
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
        legend: {
          show: true,
          bottom: 0,
          type: "scroll",
          icon: "circle",
          textStyle: { fontSize: 12, fontWeight: 700, color: "#0f172a" },
        },
        series: [
          {
            type: "pie",
            radius: ["38%", "72%"],
            center: ["50%", "46%"],
            avoidLabelOverlap: true,
            itemStyle: {
              borderRadius: 8,
              borderColor: "rgba(255,255,255,0.85)",
              borderWidth: 2,
              shadowBlur: 18,
              shadowColor: "rgba(0,0,0,0.3)",
            },
            label: {
              show: true,
              formatter: "{b}\n{c} ({d}%)",
              fontWeight: 800,
              fontSize: 12,
              color: "#0f172a",
            },
            labelLine: { show: true, length: 12, length2: 10 },
            emphasis: {
              focus: "self",
              scale: true,
              scaleSize: 10,
              label: { show: true, fontSize: 14, fontWeight: 900 },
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
      axisLabel: { fontSize: 12, fontWeight: 700, color: "#0f172a" },
      nameTextStyle: { fontWeight: 800 },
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

    if (kind === "line3d") {
      return {
        tooltip: commonTooltip,
        grid3D: {
          boxWidth: 220,
          boxDepth: 60,
          viewControl,
          light: {
            main: { intensity: 1.2, shadow: true },
            ambient: { intensity: 0.5 },
          },
        },
        xAxis3D: { type: "category", data: categories, ...commonAxis },
        yAxis3D: { type: "category", data: ["série"], ...commonAxis },
        zAxis3D: { type: "value", ...commonAxis },
        series: [
          {
            type: "line3D",
            data: data.map((d, i) => [i, 0, d.value]),
            lineStyle: { width: 6, color: colors[0] },
          },
          {
            type: "bar3D",
            data: values,
            bevelSize: 0.3,
            shading: "realistic",
            itemStyle: { opacity: 0.85 },
            label: {
              show: true,
              formatter: (p: any) => `${p.value[2]}`,
              fontWeight: 800,
              fontSize: 12,
              color: "#0f172a",
              textBorderColor: "#fff",
              textBorderWidth: 2,
            },
          },
        ],
      };
    }

    // bar3d (default)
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
          label: {
            show: true,
            formatter: (p: any) => `${p.value[2]}`,
            fontWeight: 800,
            fontSize: 13,
            color: "#0f172a",
            textBorderColor: "#fff",
            textBorderWidth: 2,
          },
          emphasis: {
            label: { show: true, fontWeight: 900, fontSize: 15 },
            itemStyle: { color: "#facc15" },
          },
        },
      ],
    };
  }, [kind, data, colors, zoomUnlocked]);

  return (
    <div
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={{ width: "100%", height: "100%", position: "relative" }}
      title={
        zoomUnlocked
          ? "Zoom liberado — use a roda do mouse"
          : "Mantenha o mouse sobre o gráfico por 5s para liberar o zoom"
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
          Segure o mouse 5s para dar zoom
        </div>
      )}
    </div>
  );
}
