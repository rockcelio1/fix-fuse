/**
 * Tipos compartilhados para respostas e erros das camadas de serviço.
 *
 * Padrão Result<T>: usado por funções de serviço que NÃO devem lançar — quem
 * chama trata sucesso/erro de forma explícita. Para mutações em React Query,
 * preferimos lançar `AppError` (ver `src/lib/errors.ts`) para o `mutationFn`
 * tratar via `onError`. Use o que fizer mais sentido caso a caso.
 */

import type { PostgrestError } from "@supabase/supabase-js";

export interface ServiceError {
  /** Mensagem amigável já em PT-BR pronta para exibir ao usuário. */
  message: string;
  /** Código original (Postgres, Supabase Auth, custom). */
  code?: string;
  /** Erro bruto, útil para logging/debug. */
  cause?: unknown;
}

export type Result<T, E = ServiceError> =
  | { ok: true; data: T }
  | { ok: false; error: E };

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });
export const fail = (error: ServiceError): Result<never> => ({ ok: false, error });

/** Pagina padrão para listagens. */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Converte PostgrestError em ServiceError padronizado. */
export function fromPostgrest(err: PostgrestError | null, fallback = "Erro ao acessar dados."): ServiceError {
  if (!err) return { message: fallback };
  return { message: err.message || fallback, code: err.code, cause: err };
}
