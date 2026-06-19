import { useEffect, useRef } from "react";

/**
 * Persiste cada keystroke de um campo em localStorage para evitar perda de
 * texto em refresh / crash / atualização. Restaura automaticamente no mount
 * caso o valor atual esteja vazio.
 *
 * Uso:
 *   useLiveAutosave("new_ticket.title", value, (v) => form.setValue("title", v));
 */
export function useLiveAutosave(
  key: string,
  value: string | undefined | null,
  setValue: (v: string) => void,
  options: { enabled?: boolean } = {},
) {
  const storageKey = `livedraft::${key}`;
  const restoredRef = useRef(false);
  const enabled = options.enabled !== false;

  // Restaura uma única vez no mount, se o valor atual estiver vazio.
  useEffect(() => {
    if (!enabled || restoredRef.current) return;
    restoredRef.current = true;
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved && !value) setValue(saved);
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  // Persiste em cada mudança (debounce mínimo via microtask).
  useEffect(() => {
    if (!enabled || !restoredRef.current) return;
    try {
      if (value && value.length > 0) {
        window.localStorage.setItem(storageKey, value);
      } else {
        window.localStorage.removeItem(storageKey);
      }
    } catch {
      /* ignore */
    }
  }, [enabled, storageKey, value]);
}

/** Limpa o autosave (chamar após submit bem-sucedido). */
export function clearLiveAutosave(...keys: string[]) {
  for (const k of keys) {
    try {
      window.localStorage.removeItem(`livedraft::${k}`);
    } catch {
      /* ignore */
    }
  }
}
