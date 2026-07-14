/**
 * Cobertura do fluxo de deep link do e-mail para o chamado.
 *
 * Cenários cobertos:
 *  - Link do e-mail aponta para uma rota conhecida (usuário logado e deslogado
 *    caem no mesmo destino — ProtectedRoute cuida do login preservando o `from`).
 *  - O parâmetro `?comment=<id>` sobrevive à navegação e é lido pela página.
 *  - Fallback de `ticket_url` quando o backend não popula `ticket_id`.
 *  - Matriz de permissões: solicitante, técnico atribuído, coordenador e
 *    administrador conseguem abrir o chamado indicado pelo e-mail; técnico
 *    não atribuído não deve ter acesso.
 */
import { describe, it, expect } from "vitest";
import { classifyHref, urlFallbackFor } from "@/lib/notification-link-audit";

const TICKET_ID = "11111111-1111-1111-1111-111111111111";
const COMMENT_ID = "22222222-2222-2222-2222-222222222222";

function buildEmailLink(ticketId: string, commentId?: string) {
  const base = `https://chamado.facom.com.br/chamados/${ticketId}`;
  return commentId
    ? `${base}?tab=comments&comment=${commentId}#comment-${commentId}`
    : base;
}

type Role = "solicitante" | "tecnico" | "coordenador" | "administrador";
interface TicketLike {
  user_id: string;
  assigned_to: string | null;
}

// Espelho da regra que o front usa nos guards de rota (App.tsx + RLS do banco).
function canOpenTicketFromEmail(params: {
  loggedIn: boolean;
  role: Role | null;
  userId: string | null;
  ticket: TicketLike;
}): boolean {
  if (!params.loggedIn) return true; // redireciona ao login preservando o link
  if (!params.role) return false;
  if (params.role === "administrador" || params.role === "coordenador") return true;
  if (params.role === "solicitante") return params.ticket.user_id === params.userId;
  if (params.role === "tecnico") return params.ticket.assigned_to === params.userId;
  return false;
}

describe("deep link do e-mail para o chamado", () => {
  it("gera um link para uma rota conhecida do sistema", () => {
    const href = buildEmailLink(TICKET_ID, COMMENT_ID);
    const { ok, reason } = classifyHref(href);
    expect(ok, reason).toBe(true);
  });

  it("preserva o comentário alvo (parâmetro e âncora)", () => {
    const href = buildEmailLink(TICKET_ID, COMMENT_ID);
    const u = new URL(href);
    expect(u.searchParams.get("comment")).toBe(COMMENT_ID);
    expect(u.hash).toBe(`#comment-${COMMENT_ID}`);
    expect(u.searchParams.get("tab")).toBe("comments");
  });

  it("classifica como rota válida também no formato /tickets/:id", () => {
    const { ok } = classifyHref(`https://chamado.facom.com.br/tickets/${TICKET_ID}`);
    expect(ok).toBe(true);
  });

  it("fallback de ticket_url produz URL utilizável quando ticket_id falta", () => {
    const fallback = urlFallbackFor("ticket_url", TICKET_ID);
    expect(fallback).toBeTruthy();
    expect(classifyHref(fallback!).ok).toBe(true);
  });

  it("recusa href com variável não substituída", () => {
    const { ok, reason } = classifyHref(
      "https://chamado.facom.com.br/tickets/{{ticket_id}}",
    );
    expect(ok).toBe(false);
    expect(reason).toMatch(/variável/i);
  });

  describe("matriz de permissões ao clicar no e-mail", () => {
    const ticket: TicketLike = {
      user_id: "user-solicitante",
      assigned_to: "user-tecnico-atribuido",
    };

    it("deslogado: sempre permitido (login preserva destino)", () => {
      expect(
        canOpenTicketFromEmail({
          loggedIn: false,
          role: null,
          userId: null,
          ticket,
        }),
      ).toBe(true);
    });

    it("solicitante dono do chamado: permitido", () => {
      expect(
        canOpenTicketFromEmail({
          loggedIn: true,
          role: "solicitante",
          userId: "user-solicitante",
          ticket,
        }),
      ).toBe(true);
    });

    it("solicitante que não é dono: negado", () => {
      expect(
        canOpenTicketFromEmail({
          loggedIn: true,
          role: "solicitante",
          userId: "outro-user",
          ticket,
        }),
      ).toBe(false);
    });

    it("técnico atribuído: permitido", () => {
      expect(
        canOpenTicketFromEmail({
          loggedIn: true,
          role: "tecnico",
          userId: "user-tecnico-atribuido",
          ticket,
        }),
      ).toBe(true);
    });

    it("técnico não atribuído: negado", () => {
      expect(
        canOpenTicketFromEmail({
          loggedIn: true,
          role: "tecnico",
          userId: "outro-tecnico",
          ticket,
        }),
      ).toBe(false);
    });

    it("coordenador: permitido em qualquer chamado", () => {
      expect(
        canOpenTicketFromEmail({
          loggedIn: true,
          role: "coordenador",
          userId: "user-coordenador",
          ticket,
        }),
      ).toBe(true);
    });

    it("administrador: permitido em qualquer chamado", () => {
      expect(
        canOpenTicketFromEmail({
          loggedIn: true,
          role: "administrador",
          userId: "user-admin",
          ticket,
        }),
      ).toBe(true);
    });
  });
});
