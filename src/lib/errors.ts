/**
 * Camada única de tratamento de erros.
 *
 * Objetivo: padronizar a forma como erros chegam ao usuário e aos logs,
 * eliminando o padrão duplicado `console.error(err); toast.error(err.message)`
 * espalhado pela base.
 *
 * Como usar:
 *   try { ... }
 *   catch (err) { handleError(err, { context: "tickets.create" }); }
 */

import { toast } from "sonner";
import { createLogger } from "@/lib/logger";

const log = createLogger("errors");

/** Erro de domínio com mensagem amigável já pronta para o usuário. */
export class AppError extends Error {
  readonly userMessage: string;
  readonly code?: string;
  readonly cause?: unknown;

  constructor(userMessage: string, options: { code?: string; cause?: unknown } = {}) {
    super(userMessage);
    this.name = "AppError";
    this.userMessage = userMessage;
    this.code = options.code;
    this.cause = options.cause;
  }
}

/** Mapeia códigos Postgres/Supabase recorrentes para mensagens em PT-BR. */
const SUPABASE_CODE_MESSAGES: Record<string, string> = {
  "23505": "Já existe um registro com esses dados.",
  "23503": "Operação inválida: registro relacionado não encontrado.",
  "23502": "Campo obrigatório não preenchido.",
  "23514": "Os dados informados não atendem aos critérios de validação (ex: nome incompleto ou telefone inválido).",
  "42501": "Permissão negada (RLS): Você não tem autorização para alterar estes dados.",
  "PGRST301": "Sessão expirada. Faça login novamente.",
  "PGRST116": "Registro não encontrado.",
  "TypeError": "Erro de conexão: Verifique sua internet ou a estabilidade do servidor.",
  "Failed to fetch": "Erro de rede: Não foi possível alcançar o servidor. Verifique sua conexão.",
};

/** Converte qualquer erro em uma mensagem segura para exibir ao usuário. */
export function toUserMessage(err: unknown): string {
  if (err instanceof AppError) return err.userMessage;

  if (err && typeof err === "object") {
    const anyErr = err as { code?: string; message?: string; error_description?: string };
    if (anyErr.code && SUPABASE_CODE_MESSAGES[anyErr.code]) {
      return SUPABASE_CODE_MESSAGES[anyErr.code];
    }
    if (anyErr.error_description) return anyErr.error_description;
    if (anyErr.message) return anyErr.message;
  }

  if (typeof err === "string") return err;
  return "Ocorreu um erro inesperado. Tente novamente em instantes.";
}

export interface HandleErrorOptions {
  /** Identificador do local que originou o erro (ex.: "tickets.create"). */
  context: string;
  /** Mensagem alternativa para o toast, sobrescrevendo a derivada do erro. */
  fallbackMessage?: string;
  /** Se `false`, não exibe toast — apenas registra. Útil para erros silenciosos. */
  silent?: boolean;
}

/** Loga + (opcionalmente) toasteia um erro. Retorna a mensagem mostrada. */
export function handleError(err: unknown, opts: HandleErrorOptions): string {
  const message = opts.fallbackMessage ?? toUserMessage(err);
  log.error(`[${opts.context}]`, err);
  if (!opts.silent) {
    toast.error(message);
  }
  return message;
}
