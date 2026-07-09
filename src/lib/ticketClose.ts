/**
 * Regras de fechamento de chamado (espelham o trigger SQL `enforce_ticket_close`).
 * Usadas no frontend para feedback imediato e nos testes automatizados.
 */

export type CloseRole = "solicitante" | "tecnico" | "coordenador" | "administrador" | string;

/** Status de chamado que já são finais — fechamento é permitido uma única vez. */
export const FINAL_TICKET_STATUSES = ["fechado", "resolvido", "cancelado"] as const;
export type FinalTicketStatus = (typeof FINAL_TICKET_STATUSES)[number];

export function isFinalStatus(status: string | null | undefined): boolean {
  return !!status && (FINAL_TICKET_STATUSES as readonly string[]).includes(status);
}

export interface CloseContext {
  role: CloseRole | null | undefined;
  userId: string | null | undefined;
  assignedTo: string | null | undefined;
  /** Se o usuário coordena o grupo técnico do chamado. */
  coordinatesTicketGroup?: boolean;
  /** Status atual do chamado — bloqueia fechamento se já for final. */
  status?: string | null;
}

export interface CloseValidation {
  ok: boolean;
  code:
    | "ok"
    | "no_user"
    | "role_not_allowed"
    | "already_final"
    | "missing_justification"
    | "justification_too_short";
  message?: string;
}

export const MIN_CLOSE_JUSTIFICATION = 10;

export function canCloseTicket(ctx: CloseContext): boolean {
  if (!ctx.userId || !ctx.role) return false;
  // Regra de "fechamento único": chamado já resolvido/fechado/cancelado não pode ser fechado de novo.
  if (isFinalStatus(ctx.status)) return false;
  if (ctx.role === "administrador" || ctx.role === "coordenador") return true;
  if (ctx.role === "tecnico") {
    if (ctx.assignedTo && ctx.assignedTo === ctx.userId) return true;
    if (ctx.coordinatesTicketGroup) return true;
  }
  return false;
}

export function validateTicketClose(
  ctx: CloseContext,
  justification: string | null | undefined,
): CloseValidation {
  if (!ctx.userId) {
    return { ok: false, code: "no_user", message: "Usuário não autenticado." };
  }
  if (isFinalStatus(ctx.status)) {
    return {
      ok: false,
      code: "already_final",
      message:
        "Este chamado já foi finalizado e só pode ser fechado uma única vez. Se necessário, reabra o chamado antes de fechá-lo novamente.",
    };
  }
  if (!canCloseTicket(ctx)) {
    return {
      ok: false,
      code: "role_not_allowed",
      message: "Seu perfil não tem permissão para fechar este chamado.",
    };
  }
  const trimmed = (justification ?? "").trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      code: "missing_justification",
      message: "Informe a justificativa do fechamento.",
    };
  }
  if (trimmed.length < MIN_CLOSE_JUSTIFICATION) {
    return {
      ok: false,
      code: "justification_too_short",
      message: `A justificativa precisa ter ao menos ${MIN_CLOSE_JUSTIFICATION} caracteres.`,
    };
  }
  return { ok: true, code: "ok" };
}

/**
 * Converte erros do backend (trigger SQL) em mensagens amigáveis.
 */
export function mapBackendCloseError(message: string | undefined | null): string {
  const msg = String(message || "");
  if (msg.includes("ticket_already_final") || msg.includes("ticket_close_already_final")) {
    return "Este chamado já foi finalizado e só pode ser fechado uma vez. Reabra o chamado antes de tentar fechá-lo novamente.";
  }
  if (msg.includes("unauthorized_ticket_close")) {
    return "Operação bloqueada pelo servidor: seu perfil não pode fechar este chamado.";
  }
  if (msg.includes("ticket_close_missing_justification")) {
    return `O servidor exige uma justificativa com pelo menos ${MIN_CLOSE_JUSTIFICATION} caracteres.`;
  }
  return msg || "Não foi possível fechar o chamado.";
}
