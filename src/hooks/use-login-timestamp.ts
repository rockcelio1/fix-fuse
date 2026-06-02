import { useEffect, useState } from "react";
import { useCurrentUser } from "@/hooks/use-current-user";

const STORAGE_KEY = "facom:last_login_at";

/**
 * Registra o timestamp do login do usuário e expõe-o para outras telas.
 * Usado para mostrar a etiqueta "NOVO" por 24h após o login em itens
 * criados depois desse momento.
 */
export function useLoginTimestamp(): number | null {
  const { user } = useCurrentUser();
  const [ts, setTs] = useState<number | null>(() => {
    const raw = typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    return raw ? Number(raw) : null;
  });

  useEffect(() => {
    if (!user?.id) return;
    const key = `${STORAGE_KEY}:${user.id}`;
    const existing = localStorage.getItem(key);
    if (!existing) {
      const now = Date.now();
      localStorage.setItem(key, String(now));
      localStorage.setItem(STORAGE_KEY, String(now));
      setTs(now);
    } else {
      localStorage.setItem(STORAGE_KEY, existing);
      setTs(Number(existing));
    }
  }, [user?.id]);

  return ts;
}

/**
 * Retorna true se o item foi criado após o último login do usuário
 * e ainda está dentro da janela de 24h.
 */
export function useIsNewSinceLogin(createdAt: string | Date | null | undefined): boolean {
  const loginTs = useLoginTimestamp();
  if (!createdAt || !loginTs) return false;
  const created = new Date(createdAt).getTime();
  if (created < loginTs) return false;
  return Date.now() - loginTs < 24 * 60 * 60 * 1000;
}
