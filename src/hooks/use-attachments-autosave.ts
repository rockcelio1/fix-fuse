import { useEffect, useRef, useState } from "react";
import {
  AUTOSAVE_DEFAULT_TTL_MS,
  buildAutosaveKey,
  type AutosaveStatus,
} from "./use-live-autosave";

/**
 * Autosave em tempo real para uma lista de anexos (File[]).
 *
 * - Persiste arquivos pequenos como base64 em localStorage com TTL.
 * - Restaura como File[] na próxima montagem (após refresh / crash).
 * - Aplica limites para não estourar a quota do navegador:
 *     • cada arquivo precisa ter <= MAX_PER_FILE
 *     • soma codificada precisa caber em MAX_TOTAL
 *   arquivos maiores são preservados apenas em memória (não no draft).
 */

interface SerializedFile {
  name: string;
  type: string;
  size: number;
  lastModified: number;
  data: string; // data URL (base64)
}

interface StoredEntry {
  v: SerializedFile[];
  t: number;
}

export interface UseAttachmentsAutosaveOptions {
  userId?: string | null;
  scope: string;
  field?: string;
  enabled?: boolean;
  ttlMs?: number;
  debounceMs?: number;
  maxPerFileBytes?: number;
  maxTotalBytes?: number;
}

const DEFAULT_FIELD = "attachments";
const DEFAULT_DEBOUNCE_MS = 600;
const MAX_PER_FILE = 1.5 * 1024 * 1024; // 1.5 MB
const MAX_TOTAL = 4 * 1024 * 1024; // 4 MB codificados

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function dataUrlToFile(meta: SerializedFile): File | null {
  try {
    const [, base64] = meta.data.split(",");
    if (!base64) return null;
    const bin = atob(base64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new File([u8], meta.name, {
      type: meta.type || "application/octet-stream",
      lastModified: meta.lastModified || Date.now(),
    });
  } catch {
    return null;
  }
}

export function useAttachmentsAutosave(
  attachments: File[],
  setAttachments: (files: File[]) => void,
  options: UseAttachmentsAutosaveOptions,
): AutosaveStatus {
  const {
    userId,
    scope,
    field = DEFAULT_FIELD,
    enabled = true,
    ttlMs = AUTOSAVE_DEFAULT_TTL_MS,
    debounceMs = DEFAULT_DEBOUNCE_MS,
    maxPerFileBytes = MAX_PER_FILE,
    maxTotalBytes = MAX_TOTAL,
  } = options;

  const storageKey = buildAutosaveKey(scope, userId, field);
  const restoredRef = useRef(false);
  const [status, setStatus] = useState<AutosaveStatus>("idle");
  const savedTimerRef = useRef<number | null>(null);
  const debounceTimerRef = useRef<number | null>(null);

  // Restaura uma única vez
  useEffect(() => {
    if (!enabled || restoredRef.current) return;
    restoredRef.current = true;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredEntry;
      if (!parsed || typeof parsed.t !== "number") return;
      if (Date.now() - parsed.t > ttlMs) {
        window.localStorage.removeItem(storageKey);
        return;
      }
      if (attachments.length > 0) return; // não sobrescreve seleção em curso
      const restored = (parsed.v || [])
        .map(dataUrlToFile)
        .filter((f): f is File => !!f);
      if (restored.length) {
        setAttachments(restored);
        setStatus("saved");
      }
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, storageKey]);

  // Persiste mudanças com debounce
  useEffect(() => {
    if (!enabled || !restoredRef.current) return;

    if (!attachments.length) {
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
    debounceTimerRef.current = window.setTimeout(async () => {
      try {
        const eligible = attachments.filter((f) => f.size <= maxPerFileBytes);
        const serialized: SerializedFile[] = [];
        let total = 0;
        for (const f of eligible) {
          const data = await fileToDataUrl(f);
          total += data.length;
          if (total > maxTotalBytes) break;
          serialized.push({
            name: f.name,
            type: f.type,
            size: f.size,
            lastModified: f.lastModified,
            data,
          });
        }
        const entry: StoredEntry = { v: serialized, t: Date.now() };
        window.localStorage.setItem(storageKey, JSON.stringify(entry));
        setStatus("saved");
        if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
        savedTimerRef.current = window.setTimeout(() => setStatus("idle"), 4000);
      } catch {
        setStatus("idle");
      }
    }, debounceMs);

    return () => {
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
    };
  }, [enabled, storageKey, attachments, debounceMs, maxPerFileBytes, maxTotalBytes]);

  return status;
}
