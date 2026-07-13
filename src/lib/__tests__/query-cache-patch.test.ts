import { describe, it, expect, beforeEach } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import {
  patchListItemById,
  removeListItemById,
  prependListItem,
  snapshotListItemById,
  patchDetail,
} from "@/lib/query-cache-patch";

type Ticket = { id: string; status: string; title: string };

let qc: QueryClient;

beforeEach(() => {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

describe("patchListItemById", () => {
  it("aplica patch superficial apenas no item com id correspondente", () => {
    qc.setQueryData(["tickets", { page: 1 }], {
      data: [
        { id: "a", status: "aberto", title: "A" },
        { id: "b", status: "aberto", title: "B" },
      ],
      count: 2,
    });

    patchListItemById<Ticket>(qc, ["tickets"], "b", { status: "fechado" });

    const cached = qc.getQueryData<{ data: Ticket[] }>(["tickets", { page: 1 }])!;
    expect(cached.data[0]).toEqual({ id: "a", status: "aberto", title: "A" });
    expect(cached.data[1]).toEqual({ id: "b", status: "fechado", title: "B" });
  });

  it("propaga o patch para todas as queries que casam com a chave base", () => {
    qc.setQueryData(["tickets", { view: "list" }], {
      data: [{ id: "x", status: "aberto", title: "X" }],
    });
    qc.setQueryData(["tickets", { view: "kanban" }], {
      data: [{ id: "x", status: "aberto", title: "X" }],
    });

    patchListItemById<Ticket>(qc, ["tickets"], "x", { status: "em_atendimento" });

    expect(
      qc.getQueryData<{ data: Ticket[] }>(["tickets", { view: "list" }])!.data[0].status,
    ).toBe("em_atendimento");
    expect(
      qc.getQueryData<{ data: Ticket[] }>(["tickets", { view: "kanban" }])!.data[0].status,
    ).toBe("em_atendimento");
  });

  it("não altera referência do cache quando o id não existe (respeita chave)", () => {
    const initial = { data: [{ id: "a", status: "aberto", title: "A" }], count: 1 };
    qc.setQueryData(["tickets"], initial);

    patchListItemById<Ticket>(qc, ["tickets"], "inexistente", { status: "fechado" });

    expect(qc.getQueryData(["tickets"])).toBe(initial);
  });

  it("permite rollback via snapshot em caso de erro", () => {
    qc.setQueryData(["tickets"], {
      data: [{ id: "a", status: "aberto", title: "A" }],
    });

    const snap = snapshotListItemById<Ticket>(qc, ["tickets"], "a");
    expect(snap).toEqual({ id: "a", status: "aberto", title: "A" });

    patchListItemById<Ticket>(qc, ["tickets"], "a", { status: "fechado" });
    expect(
      qc.getQueryData<{ data: Ticket[] }>(["tickets"])!.data[0].status,
    ).toBe("fechado");

    // Rollback
    patchListItemById<Ticket>(qc, ["tickets"], "a", snap!);
    expect(qc.getQueryData<{ data: Ticket[] }>(["tickets"])!.data[0]).toEqual(snap);
  });
});

describe("removeListItemById / prependListItem", () => {
  it("remove item e decrementa count", () => {
    qc.setQueryData(["tickets"], {
      data: [
        { id: "a", status: "aberto", title: "A" },
        { id: "b", status: "aberto", title: "B" },
      ],
      count: 2,
    });
    removeListItemById<Ticket>(qc, ["tickets"], "a");
    const cached = qc.getQueryData<{ data: Ticket[]; count: number }>(["tickets"])!;
    expect(cached.data.map((t) => t.id)).toEqual(["b"]);
    expect(cached.count).toBe(1);
  });

  it("prepend evita duplicatas por id", () => {
    qc.setQueryData(["tickets"], {
      data: [{ id: "a", status: "aberto", title: "A" }],
      count: 1,
    });
    prependListItem<Ticket>(qc, ["tickets"], { id: "a", status: "aberto", title: "A" });
    expect(
      qc.getQueryData<{ data: Ticket[]; count: number }>(["tickets"])!.data,
    ).toHaveLength(1);

    prependListItem<Ticket>(qc, ["tickets"], { id: "b", status: "aberto", title: "B" });
    const cached = qc.getQueryData<{ data: Ticket[]; count: number }>(["tickets"])!;
    expect(cached.data[0].id).toBe("b");
    expect(cached.count).toBe(2);
  });
});

describe("patchDetail", () => {
  it("mescla patch no cache do detalhe respeitando a chave", () => {
    qc.setQueryData(["ticket", "abc"], {
      id: "abc",
      status: "aberto",
      title: "Original",
    });

    patchDetail<Ticket>(qc, ["ticket", "abc"], { status: "fechado" });

    expect(qc.getQueryData(["ticket", "abc"])).toEqual({
      id: "abc",
      status: "fechado",
      title: "Original",
    });
  });

  it("não cria entrada quando a chave não existe (evita cache fantasma)", () => {
    patchDetail<Ticket>(qc, ["ticket", "missing"], { status: "fechado" });
    expect(qc.getQueryData(["ticket", "missing"])).toBeUndefined();
  });

  it("suporta snapshot/rollback simulando falha de mutação", () => {
    const original = { id: "abc", status: "aberto", title: "T" } as Ticket;
    qc.setQueryData(["ticket", "abc"], original);

    const snap = qc.getQueryData<Ticket>(["ticket", "abc"]);
    patchDetail<Ticket>(qc, ["ticket", "abc"], { status: "em_atendimento" });
    expect(qc.getQueryData<Ticket>(["ticket", "abc"])!.status).toBe("em_atendimento");

    // rollback
    qc.setQueryData(["ticket", "abc"], snap);
    expect(qc.getQueryData(["ticket", "abc"])).toEqual(original);
  });
});
