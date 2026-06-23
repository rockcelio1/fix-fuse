import { useMemo } from "react";
import ReactECharts from "echarts-for-react";
import "echarts-gl";

type ChartKind = "bar3d" | "pie3d" | "line3d";

interface Chart3DProps {
  kind: ChartKind;
  data: Array<{ name: string; value: number; color?: string }>;
  colors?: string[];
  height?: number | string;
  /**
   * Velocidade de rotação automática do gráfico 3D (graus por segundo).
   * Aplica-se apenas a gráficos com `grid3D`/`globe` (bar3d / line3d).
   */
  autoRotateSpeed?: number;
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

/**
 * Componente reutilizável para gráficos 3D com rotação automática.
 * Encapsula echarts-gl para manter a configuração consistente em todo o dashboard
 * e isolar a dependência do restante da aplicação.
 */
export function Chart3D({
  kind,
  data,
  colors = DEFAULT_COLORS,
  height = 300,
  autoRotateSpeed: _autoRotateSpeed = 0,
}: Chart3DProps) {
  const option = useMemo(() => {
    if (kind === "pie3d") {
      return {
        tooltip: { trigger: "item", confine: true },
        legend: {
          show: true,
          bottom: 0,
          type: "scroll",
          icon: "circle",
          textStyle: { fontSize: 11 },
        },
        series: [
          {
            type: "pie",
            radius: ["35%", "70%"],
            center: ["50%", "48%"],
            roseType: "radius",
            avoidLabelOverlap: true,
            itemStyle: {
              borderRadius: 8,
              borderColor: "rgba(255,255,255,0.6)",
              borderWidth: 2,
              shadowBlur: 20,
              shadowColor: "rgba(0,0,0,0.35)",
            },
            label: { fontWeight: 800, fontSize: 11, color: "#0f172a" },
            emphasis: {
              focus: "self",
              scale: true,
              scaleSize: 12,
              itemStyle: { shadowBlur: 30, shadowColor: "rgba(0,0,0,0.5)" },
              label: { show: true, fontSize: 13, fontWeight: 900 },
            },
            data: data.map((d, i) => ({
              name: d.name,
              value: d.value,
              itemStyle: { color: d.color || colors[i % colors.length] },
            })),
            animationType: "scale",
            animationEasing: "elasticOut",
          },
        ],
      };
    }

    const categories = data.map((d) => d.name);
    const values = data.map((d, i) => ({
      value: [i, 0, d.value],
      itemStyle: { color: d.color || colors[i % colors.length] },
    }));

    if (kind === "line3d") {
      return {
        tooltip: { confine: true },
        grid3D: {
          boxWidth: 200,
          boxDepth: 60,
          viewControl: {
            autoRotate: true,
            autoRotateSpeed,
            distance: 200,
            alpha: 25,
          },
          light: {
            main: { intensity: 1.2, shadow: true },
            ambient: { intensity: 0.4 },
          },
        },
        xAxis3D: { type: "category", data: categories },
        yAxis3D: { type: "category", data: ["série"] },
        zAxis3D: { type: "value" },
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
          },
        ],
      };
    }

    // bar3d (default)
    return {
      tooltip: { confine: true },
      grid3D: {
        boxWidth: 200,
        boxDepth: 60,
        viewControl: {
          autoRotate: true,
          autoRotateSpeed,
          distance: 200,
          alpha: 25,
        },
        light: {
          main: { intensity: 1.2, shadow: true, shadowQuality: "medium" },
          ambient: { intensity: 0.4 },
        },
      },
      xAxis3D: { type: "category", data: categories },
      yAxis3D: { type: "category", data: ["série"] },
      zAxis3D: { type: "value" },
      series: [
        {
          type: "bar3D",
          data: values,
          shading: "realistic",
          bevelSize: 0.3,
          bevelSmoothness: 4,
          itemStyle: { opacity: 0.95 },
          emphasis: {
            label: { show: true, fontWeight: 800 },
            itemStyle: { color: "#facc15" },
          },
        },
      ],
    };
  }, [kind, data, colors, autoRotateSpeed]);

  return (
    <ReactECharts
      option={option}
      style={{ height, width: "100%" }}
      notMerge
      lazyUpdate
      opts={{ renderer: "canvas" }}
    />
  );
}
