import { useEffect, useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";

const MAX_VIEWS = 10;
const COUNTDOWN_SECONDS = 7;

function storageKeyFor(userId: string | null | undefined) {
  return `new_ticket_warning_views_${userId ?? "anon"}`;
}

function readCount(userId: string | null | undefined): number {
  try {
    const raw = localStorage.getItem(storageKeyFor(userId));
    const n = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(n) ? n : 0;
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
 * - Borda vermelha piscando + fundo esmaecido.
 * - Contador de 7s antes de liberar o fechamento.
 * - Não permite fechar clicando fora nem com ESC.
 * - Exibido até 10 vezes por usuário.
 */
export function NewTicketWarningDialog({ userId }: Props) {
  const initialOpen = useMemo(() => readCount(userId) < MAX_VIEWS, [userId]);
  const [open, setOpen] = useState(initialOpen);
  const [secondsLeft, setSecondsLeft] = useState(COUNTDOWN_SECONDS);

  // Incrementa contador ao abrir (apenas uma vez por montagem).
  useEffect(() => {
    if (!open) return;
    const current = readCount(userId);
    if (current < MAX_VIEWS) writeCount(userId, current + 1);
  }, [open, userId]);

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

  const canClose = secondsLeft === 0;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="new-ticket-warning-title"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={(e) => {
        // Não fecha clicando fora
        e.stopPropagation();
      }}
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
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between gap-4">
          <span className="text-sm text-muted-foreground">
            {canClose
              ? "Você já pode prosseguir."
              : `Aguarde ${secondsLeft}s para confirmar a leitura...`}
          </span>
          <button
            type="button"
            disabled={!canClose}
            onClick={() => setOpen(false)}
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
