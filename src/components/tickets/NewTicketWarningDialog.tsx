import { useEffect, useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

const MAX_VIEWS = 5;
const COUNTDOWN_SECONDS = 7;

function storageKeyFor(userId: string | null | undefined) {
  return `new_ticket_warning_views_${userId ?? "anon"}`;
}

function readCount(userId: string | null | undefined): number {
  try {
    const raw = localStorage.getItem(storageKeyFor(userId));
    const n = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

function writeCount(userId: string | null | undefined, n: number) {
  try {
    localStorage.setItem(storageKeyFor(userId), String(n));
  } catch {
    /* noop */
  }
}

interface Props {
  userId: string | null | undefined;
}

/**
 * Aviso obrigatório exibido ao abrir um novo chamado.
 * - Exibido no máximo {MAX_VIEWS} vezes por usuário.
 * - Mostra o contador "X de N" na tela.
 * - Registra cada leitura confirmada no banco (tabela new_ticket_warning_views)
 *   e contabiliza localmente para parar de exibir após o limite.
 */
export function NewTicketWarningDialog({ userId }: Props) {
  // Tenta sincronizar a contagem com o banco (fonte oficial).
  const [remoteCount, setRemoteCount] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!userId) {
      setRemoteCount(0);
      return;
    }
    (async () => {
      const { count, error } = await supabase
        .from("new_ticket_warning_views")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);
      if (cancelled) return;
      if (!error && typeof count === "number") {
        setRemoteCount(count);
        // Mantém o localStorage alinhado para evitar reabrir após limpar o cache.
        if (count > readCount(userId)) writeCount(userId, count);
      } else {
        setRemoteCount(readCount(userId));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const localCount = useMemo(() => readCount(userId), [userId]);
  const currentCount = remoteCount ?? localCount;
  const shouldShow = currentCount < MAX_VIEWS;

  const [open, setOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(COUNTDOWN_SECONDS);
  const [saving, setSaving] = useState(false);

  // Abre apenas após confirmar a contagem.
  useEffect(() => {
    if (remoteCount === null) return;
    setOpen(shouldShow);
  }, [remoteCount, shouldShow]);

  // Contagem regressiva
  useEffect(() => {
    if (!open) return;
    setSecondsLeft(COUNTDOWN_SECONDS);
    const interval = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [open]);

  // Bloqueia ESC e rolagem do body enquanto aberto
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open) return null;

  const canClose = secondsLeft === 0 && !saving;
  const viewNumber = Math.min(currentCount + 1, MAX_VIEWS);

  const handleAcknowledge = async () => {
    if (!canClose) return;
    setSaving(true);
    try {
      if (userId) {
        await supabase.from("new_ticket_warning_views").insert({
          user_id: userId,
          view_number: viewNumber,
          user_agent:
            typeof navigator !== "undefined" ? navigator.userAgent : null,
        } as any);
      }
    } catch (err) {
      console.error("Falha ao registrar leitura do aviso:", err);
    } finally {
      writeCount(userId, viewNumber);
      setSaving(false);
      setOpen(false);
    }
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="new-ticket-warning-title"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="relative w-[min(92vw,520px)] rounded-xl bg-background p-6 shadow-2xl border-4 border-red-600 animate-pulse"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-8 w-8 text-red-600 shrink-0" aria-hidden="true" />
          <div className="flex-1">
            <h2
              id="new-ticket-warning-title"
              className="text-xl font-bold text-red-600 mb-3"
            >
              Atenção ao preencher o chamado!
            </h2>
            <p className="text-base leading-relaxed">
              Caso o chamado esteja incompleto, incorreto ou não seja compreendido,
              o administrador poderá cancelá-lo.
            </p>
            <p className="mt-3 text-sm font-semibold text-red-700">
              Esta tela já apareceu {viewNumber} de {MAX_VIEWS} vez(es).
              {viewNumber === MAX_VIEWS && " Após esta leitura, ela não será mais exibida."}
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between gap-4">
          <span className="text-sm text-muted-foreground">
            {canClose
              ? "Você já pode prosseguir."
              : saving
              ? "Registrando leitura..."
              : `Aguarde ${secondsLeft}s para confirmar a leitura...`}
          </span>
          <button
            type="button"
            disabled={!canClose}
            onClick={handleAcknowledge}
            className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {canClose ? "Li e entendi" : `Aguarde (${secondsLeft})`}
          </button>
        </div>
      </div>
    </div>
  );
}

export default NewTicketWarningDialog;
