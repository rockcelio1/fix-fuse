import { describe, it, expect } from "vitest";
import {
  computeDashboardFingerprint,
  shouldSkipDashboardRefetch,
  type DashTicket,
  type DashEvaluation,
} from "@/lib/dashboard-cache";

const ticketsA: DashTicket[] = [
  { id: "1", status: "aberto", created_at: "2026-01-01", ticket_categories: { name: "Rede" } },
  { id: "2", status: "fechado", created_at: "2026-01-02", ticket_categories: { name: "Hardware" } },
];
const evalsA: DashEvaluation[] = [
  { user_id: "u1", rating: 5 },
  { user_id: "u2", rating: 4 },
];

describe("dashboard cache (fingerprint)", () => {
  it("produz o MESMO fingerprint para dados idênticos (não deve refazer fetch/render)", () => {
    const fp1 = computeDashboardFingerprint(ticketsA, evalsA);
    const fp2 = computeDashboardFingerprint([...ticketsA], [...evalsA]);
    expect(fp1).toBe(fp2);
    expect(shouldSkipDashboardRefetch(fp1, ticketsA, evalsA)).toBe(true);
  });

  it("não dispara refetch quando NÃO há alteração em tickets nem em ticket_evaluations", () => {
    const prev = computeDashboardFingerprint(ticketsA, evalsA);
    // Simula um evento de Realtime que reentregou o mesmo conjunto de dados.
    expect(shouldSkipDashboardRefetch(prev, ticketsA, evalsA)).toBe(true);
  });

  it("DISPARA refetch quando o status de um ticket muda", () => {
    const prev = computeDashboardFingerprint(ticketsA, evalsA);
    const changed: DashTicket[] = [
      { ...ticketsA[0], status: "resolvido" },
      ticketsA[1],
    ];
    expect(shouldSkipDashboardRefetch(prev, changed, evalsA)).toBe(false);
  });

  it("DISPARA refetch quando uma avaliação é adicionada", () => {
    const prev = computeDashboardFingerprint(ticketsA, evalsA);
    const moreEvals: DashEvaluation[] = [...evalsA, { user_id: "u3", rating: 3 }];
    expect(shouldSkipDashboardRefetch(prev, ticketsA, moreEvals)).toBe(false);
  });

  it("ignora campos irrelevantes — ordem das categorias preservada não muda fingerprint", () => {
    const prev = computeDashboardFingerprint(ticketsA, evalsA);
    const reshaped: DashTicket[] = ticketsA.map((t) => ({
      ...t,
      // Campos extras adicionados pelo Supabase não fazem parte do fingerprint.
      ...(({ user_id: "x", title: "y" } as unknown) as Partial<DashTicket>),
    }));
    expect(shouldSkipDashboardRefetch(prev, reshaped, evalsA)).toBe(true);
  });
});
