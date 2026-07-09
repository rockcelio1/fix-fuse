import { describe, it, expect } from "vitest";
import {
  canCloseTicket,
  validateTicketClose,
  mapBackendCloseError,
  MIN_CLOSE_JUSTIFICATION,
} from "./ticketClose";

const USER = "user-1";
const OTHER = "user-2";
const JUSTIFY_OK = "Problema resolvido em campo com troca do cabo de rede.";
const JUSTIFY_SHORT = "ok";

describe("regras de fechamento de chamado", () => {
  describe("canCloseTicket", () => {
    it("solicitante NUNCA pode fechar", () => {
      expect(canCloseTicket({ role: "solicitante", userId: USER, assignedTo: USER })).toBe(false);
      expect(
        canCloseTicket({ role: "solicitante", userId: USER, assignedTo: null, coordinatesTicketGroup: true }),
      ).toBe(false);
    });

    it("técnico SEM atribuição não pode fechar", () => {
      expect(canCloseTicket({ role: "tecnico", userId: USER, assignedTo: OTHER })).toBe(false);
      expect(canCloseTicket({ role: "tecnico", userId: USER, assignedTo: null })).toBe(false);
    });

    it("técnico ATRIBUÍDO pode fechar", () => {
      expect(canCloseTicket({ role: "tecnico", userId: USER, assignedTo: USER })).toBe(true);
    });

    it("técnico coordenador do grupo do chamado pode fechar", () => {
      expect(
        canCloseTicket({ role: "tecnico", userId: USER, assignedTo: OTHER, coordinatesTicketGroup: true }),
      ).toBe(true);
    });

    it("coordenador e administrador sempre podem fechar", () => {
      expect(canCloseTicket({ role: "coordenador", userId: USER, assignedTo: OTHER })).toBe(true);
      expect(canCloseTicket({ role: "administrador", userId: USER, assignedTo: OTHER })).toBe(true);
    });

    describe("regra de fechamento único (status final)", () => {
      // Cobre os três pontos de entrada do sistema: lista Meus Chamados,
      // detalhe do chamado e ação rápida.
      const contexts = [
        { label: "lista Meus Chamados (admin)", ctx: { role: "administrador", userId: USER, assignedTo: OTHER } },
        { label: "detalhe do chamado (técnico atribuído)", ctx: { role: "tecnico", userId: USER, assignedTo: USER } },
        { label: "ação rápida (coordenador)", ctx: { role: "coordenador", userId: USER, assignedTo: OTHER } },
      ] as const;

      for (const { label, ctx } of contexts) {
        it(`${label}: bloqueia fechar quando status = 'resolvido'`, () => {
          expect(canCloseTicket({ ...ctx, status: "resolvido" })).toBe(false);
          const r = validateTicketClose({ ...ctx, status: "resolvido" }, JUSTIFY_OK);
          expect(r.ok).toBe(false);
          expect(r.code).toBe("already_final");
          expect(r.message).toMatch(/finalizado.*uma.*vez/i);
        });

        it(`${label}: bloqueia fechar quando status = 'fechado'`, () => {
          expect(canCloseTicket({ ...ctx, status: "fechado" })).toBe(false);
        });

        it(`${label}: bloqueia fechar quando status = 'cancelado'`, () => {
          expect(canCloseTicket({ ...ctx, status: "cancelado" })).toBe(false);
        });

        it(`${label}: permite fechar quando status é 'em_atendimento'`, () => {
          expect(canCloseTicket({ ...ctx, status: "em_atendimento" })).toBe(true);
        });
      }
    });



    it("usuário sem id ou role nunca pode fechar", () => {
      expect(canCloseTicket({ role: "administrador", userId: null, assignedTo: USER })).toBe(false);
      expect(canCloseTicket({ role: null, userId: USER, assignedTo: USER })).toBe(false);
    });
  });

  describe("validateTicketClose", () => {
    it("bloqueia solicitante mesmo com justificativa válida", () => {
      const r = validateTicketClose(
        { role: "solicitante", userId: USER, assignedTo: USER },
        JUSTIFY_OK,
      );
      expect(r.ok).toBe(false);
      expect(r.code).toBe("role_not_allowed");
    });

    it("exige justificativa com no mínimo " + MIN_CLOSE_JUSTIFICATION + " caracteres", () => {
      const r = validateTicketClose(
        { role: "administrador", userId: USER, assignedTo: OTHER },
        JUSTIFY_SHORT,
      );
      expect(r.ok).toBe(false);
      expect(r.code).toBe("justification_too_short");
    });

    it("rejeita justificativa vazia", () => {
      const r = validateTicketClose(
        { role: "administrador", userId: USER, assignedTo: OTHER },
        "   ",
      );
      expect(r.ok).toBe(false);
      expect(r.code).toBe("missing_justification");
    });

    it("aceita administrador com justificativa válida", () => {
      const r = validateTicketClose(
        { role: "administrador", userId: USER, assignedTo: OTHER },
        JUSTIFY_OK,
      );
      expect(r.ok).toBe(true);
    });

    it("aceita técnico atribuído com justificativa válida", () => {
      const r = validateTicketClose(
        { role: "tecnico", userId: USER, assignedTo: USER },
        JUSTIFY_OK,
      );
      expect(r.ok).toBe(true);
    });

    it("bloqueia técnico não atribuído mesmo com justificativa válida", () => {
      const r = validateTicketClose(
        { role: "tecnico", userId: USER, assignedTo: OTHER },
        JUSTIFY_OK,
      );
      expect(r.ok).toBe(false);
      expect(r.code).toBe("role_not_allowed");
    });
  });

  describe("mapBackendCloseError", () => {
    it("traduz erro de autorização do trigger SQL", () => {
      expect(
        mapBackendCloseError(
          'new row violates check constraint... unauthorized_ticket_close: perfil sem permissão',
        ),
      ).toMatch(/seu perfil n[ãa]o pode fechar/i);
    });

    it("traduz erro de justificativa ausente do trigger SQL", () => {
      expect(
        mapBackendCloseError("error: ticket_close_missing_justification: informe a justificativa"),
      ).toMatch(/justificativa.*10/i);
    });

    it("traduz erro de fechamento único do trigger SQL", () => {
      expect(
        mapBackendCloseError("error: ticket_close_already_final: chamado já resolvido"),
      ).toMatch(/uma vez/i);
    });

    it("devolve mensagem original quando não é erro conhecido", () => {
      expect(mapBackendCloseError("network down")).toBe("network down");
    });

    it("usa fallback amigável quando mensagem é vazia", () => {
      expect(mapBackendCloseError(undefined)).toMatch(/n[ãa]o foi poss[íi]vel/i);
    });
  });
});
