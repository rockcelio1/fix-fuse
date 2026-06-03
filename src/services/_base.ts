/**
 * Utilidades base para a camada de serviços.
 *
 * Centraliza:
 *  - Wrapper `run` para transformar promises do Supabase em `Result<T>`
 *  - Wrapper `runOrThrow` para mutações que devem lançar `AppError`
 *  - Helpers de log padronizados
 */

import { AppError, toUserMessage } from "@/lib/errors";
import { createLogger } from "@/lib/logger";
import { fromPostgrest, ok, fail, type Result } from "@/lib/types";
import type { PostgrestError } from "@supabase/supabase-js";

const log = createLogger("services");

interface SupabaseLike<T> {
  data: T | null;
  error: PostgrestError | null;
}

/** Executa uma query Supabase e devolve `Result<T>`. Não lança. */
export async function run<T>(
  promise: PromiseLike<SupabaseLike<T>>,
  context: string,
): Promise<Result<T>> {
  try {
    const { data, error } = await promise;
    if (error) {
      log.warn(`[${context}]`, error.message, error.code);
      return fail(fromPostgrest(error));
    }
    return ok(data as T);
  } catch (err) {
    log.error(`[${context}]`, err);
    return fail({ message: toUserMessage(err), cause: err });
  }
}

/** Executa uma query Supabase e lança `AppError` em caso de falha. */
export async function runOrThrow<T>(
  promise: PromiseLike<SupabaseLike<T>>,
  context: string,
): Promise<T> {
  const result = await run(promise, context);
  if (!result.ok) {
    throw new AppError(result.error.message, { code: result.error.code, cause: result.error.cause });
  }
  return result.data;
}
