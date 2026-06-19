import { useEffect, useRef, useState } from "react";

/**
 * Autosave em tempo real, por usuário e por tela, com expiração (TTL).
 *
 * - Persiste cada keystroke / mudança em localStorage.
 * - Namespace: livedraft::v2::<userId|anon>::<scope>::<field>
 * - Restaura automaticamente no mount se o valor atual estiver vazio.
 * - Expira rascunhos antigos (default 24h) — limpeza global ao montar.
 * - Suporta strings ou valores serializáveis (objeto/array) via JSON.
 * - Expõe status: "idle" | "saving" | "saved" para UI acessível.
 */

export type AutosaveStatus = "idle" | "saving" | "saved";

const PREFIX = "livedraft::v2::";
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const DEFAULT_DEBOUNCE_MS = 400;

interface StoredEntry<T> {
  v: T;
  t: number; // timestamp ms
}

export interface UseLiveAutosaveOptions<T> {
  /** Identificador do usuário autenticado. "anon" se ausente. */
  userId?: string | null;
  /** Escopo da tela, ex: "new_ticket". Obrigatório para isolar entre telas. */
  scope: string;
  /** Habilita/desabilita o autosave. */
  enabled?: boolean;
  /** TTL em ms (default 24h). */
  ttlMs?: number;
  /** Debounce de gravação (default 400ms). */
  debounceMs?: number;
  /** Considera valor "vazio" para fins de restauração. */
  isEmpty?: (value: T | undefined | null) => boolean;
}

export function buildAutosaveKey(
  scope: string,
  userId: string | null | undefined,
  field: string,
) {
  const uid = userId && userId.length > 0 ? userId : "anon";
  return `${PREFIX}${uid}::${scope}::${field}`;
}
// alias interno usado pelo restante do arquivo
const buildKey = buildAutosaveKey;
export const AUTOSAVE_DEFAULT_TTL_MS = DEFAULT_TTL_MS;

function defaultIsEmpty<T>(v: T | undefined | null): boolean {
  if (v == null) return true;
  if (typeof v === "string") return v.length === 0;
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

/** Remove rascunhos expirados de TODAS as chaves do namespace livedraft v2. */
export function purgeExpiredAutosaves(ttlMs: number = DEFAULT_TTL_MS) {
  try {
    const now = Date.now();
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(PREFIX)) continue;
      try {
        const raw = window.localStorage.getItem(k);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as StoredEntry<unknown>;
        if (!parsed || typeof parsed.t !== "number" || now - parsed.t > ttlMs) {
          toRemove.push(k);
        }
      } catch {
        toRemove.push(k); // formato inválido = lixo
      }
    }
    toRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

export function useLiveAutosave<T = string>(
  field: string,
  value: T,
  setValue: (v: T) => void,
  options: UseLiveAutosaveOptions<T>,
): AutosaveStatus {
  const {
    userId,
    scope,
    enabled = true,
    ttlMs = DEFAULT_TTL_MS,
    debounceMs = DEFAULT_DEBOUNCE_MS,
    isEmpty = defaultIsEmpty,
  } = options;

  const storageKey = buildKey(scope, userId, field);
  const restoredRef = useRef(false);
  const [status, setStatus] = useState<AutosaveStatus>("idle");
  const savedTimerRef = useRef<number | null>(null);
  const debounceTimerRef = useRef<number | null>(null);

  // Limpeza global de expirados — uma vez por mount.
  useEffect(() => {
    purgeExpiredAutosaves(ttlMs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Restaura uma única vez quando temos chave estável e valor vazio.
  useEffect(() => {
    if (!enabled || restoredRef.current) return;
    restoredRef.current = true;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredEntry<T>;
      if (!parsed || typeof parsed.t !== "number") return;
      if (Date.now() - parsed.t > ttlMs) {
        window.localStorage.removeItem(storageKey);
        return;
      }
      if (isEmpty(value) && !isEmpty(parsed.v)) {
        setValue(parsed.v);
        setStatus("saved");
      }
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, storageKey]);

  // Persiste com debounce, atualizando status.
  useEffect(() => {
    if (!enabled || !restoredRef.current) return;

    if (isEmpty(value)) {
      try {
        window.localStorage.removeItem(storageKey);
      } catch {
        /* ignore */
      }
      setStatus("idle");
      return;
    }

    setStatus("saving");
    if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = window.setTimeout(() => {
      try {
        const entry: StoredEntry<T> = { v: value, t: Date.now() };
        window.localStorage.setItem(storageKey, JSON.stringify(entry));
        setStatus("saved");
        if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
        // Mantém "saved" visível; volta a "idle" só após inatividade longa
        savedTimerRef.current = window.setTimeout(() => setStatus("idle"), 4000);
      } catch {
        /* ignore */
      }
    }, debounceMs);

    return () => {
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
    };
  }, [enabled, storageKey, value, debounceMs, isEmpty]);

  return status;
}

/** Limpa rascunhos específicos (chamar após submit bem-sucedido). */
export function clearLiveAutosave(
  scope: string,
  userId: string | null | undefined,
  ...fields: string[]
) {
  for (const f of fields) {
    try {
      window.localStorage.removeItem(buildKey(scope, userId, f));
    } catch {
      /* ignore */
    }
  }
}
