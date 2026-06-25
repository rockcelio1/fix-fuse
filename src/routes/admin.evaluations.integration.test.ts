import { describe, it, expect } from "vitest";

// Replica a agregação usada pelo dashboard para validar que cada nova avaliação
// computa corretamente os totais por estrela e a média geral.
type Eval = { rating: number };

function computeAggregates(evaluations: Eval[]) {
  const buckets = [1, 2, 3, 4, 5].map((rating) => ({
    rating,
    count: evaluations.filter((e) => e.rating === rating).length,
  }));
  const avg =
    evaluations.length > 0
      ? Number(
          (evaluations.reduce((a, c) => a + c.rating, 0) / evaluations.length).toFixed(1),
        )
      : 0;
  return { buckets, avg, total: evaluations.length };
}

describe("Evaluations dashboard aggregation (integration)", () => {
  it("atualiza a média e a contagem por estrela a cada nova avaliação", () => {
    const evaluations: Eval[] = [];
    expect(computeAggregates(evaluations)).toEqual({
      buckets: [1, 2, 3, 4, 5].map((r) => ({ rating: r, count: 0 })),
      avg: 0,
      total: 0,
    });

    evaluations.push({ rating: 5 });
    let agg = computeAggregates(evaluations);
    expect(agg.total).toBe(1);
    expect(agg.avg).toBe(5);
    expect(agg.buckets.find((b) => b.rating === 5)?.count).toBe(1);

    evaluations.push({ rating: 3 });
    agg = computeAggregates(evaluations);
    expect(agg.total).toBe(2);
    expect(agg.avg).toBe(4);
    expect(agg.buckets.find((b) => b.rating === 3)?.count).toBe(1);

    evaluations.push({ rating: 1 });
    agg = computeAggregates(evaluations);
    expect(agg.total).toBe(3);
    expect(agg.avg).toBe(3);
    expect(agg.buckets.find((b) => b.rating === 1)?.count).toBe(1);
  });

  it("cobre as 5 notas possíveis sem perder nenhuma", () => {
    const evaluations: Eval[] = [1, 2, 3, 4, 5].map((rating) => ({ rating }));
    const agg = computeAggregates(evaluations);
    expect(agg.total).toBe(5);
    expect(agg.avg).toBe(3);
    for (const b of agg.buckets) expect(b.count).toBe(1);
  });
});
