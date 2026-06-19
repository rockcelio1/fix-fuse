import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AlertTriangle, ExternalLink, PlayCircle, X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useCurrentUser } from "@/hooks/use-current-user";
import { supabase } from "@/integrations/supabase/client";

const ALERT_KEY = "email_spam_warning";
const MAX_VIEWS = 3;
const AUTO_CLOSE_MS = 10_000;
const OUTLOOK_URL =
  "https://outlook.cloud.microsoft/mail/junkemail/id/AAQkADc4OWU2ZjU2LWZmZjktNDljNy1iY2Q0LWE3MzQ2OWY5YmE3ZgAQAP2sIsAKZHVItNshVNOuRVI%3D";
const VIDEO_URL = "/tutorials/retirar-email-spam-outlook.mp4";

function localKey(userId: string) {
  return `email_spam_warning_view_count:${userId}`;
}

interface ActiveLoginAlert {
  alert_key: string;
  title: string;
  view_count: number;
  max_views: number;
}

export function SpamWarningModal() {
  const { user } = useCurrentUser();
  const [open, setOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [status, setStatus] = useState<{ view_count: number; max_views: number } | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [activeAlerts, setActiveAlerts] = useState<ActiveLoginAlert[]>([]);
  const [search, setSearch] = useState("");
  const prefersReducedMotion = useReducedMotion();

  const limitReached = !!status && status.view_count >= status.max_views;
  const wontShowAgain = dismissed || limitReached;

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;

    (async () => {
      try {
        const { data: list } = await (supabase.rpc as any)("list_active_login_alerts");
        if (!cancelled && Array.isArray(list)) setActiveAlerts(list as ActiveLoginAlert[]);

        try {
          const { data: viewRow } = await (supabase as any)
            .from("user_alert_views")
            .select("dismissed_at")
            .eq("user_id", user.id)
            .eq("alert_key", ALERT_KEY)
            .maybeSingle();
          if (!cancelled && viewRow?.dismissed_at) setDismissed(true);
        } catch {
          /* noop */
        }

        const { data, error } = await (supabase.rpc as any)(
          "increment_user_alert_view",
          { p_alert_key: ALERT_KEY, p_max_views: MAX_VIEWS }
        );
        if (cancelled) return;
        if (error) throw error;
        const result = data as { should_show?: boolean; view_count?: number; max_views?: number } | null;
        if (result?.view_count != null && result?.max_views != null) {
          setStatus({ view_count: result.view_count, max_views: result.max_views });
        }
        if (result?.should_show) setOpen(true);
      } catch {
        try {
          const count = Number(localStorage.getItem(localKey(user.id)) || "0");
          if (count >= MAX_VIEWS) return;
          localStorage.setItem(localKey(user.id), String(count + 1));
          if (!cancelled) {
            setStatus({ view_count: count + 1, max_views: MAX_VIEWS });
            setOpen(true);
          }
        } catch {
          if (!cancelled) setOpen(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => setOpen(false), AUTO_CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  // Após atingir o limite (3x), dispensa automaticamente o aviso para o usuário
  useEffect(() => {
    if (!user?.id || !limitReached || dismissed) return;
    (async () => {
      try {
        await (supabase.rpc as any)("dismiss_user_alert", { p_alert_key: ALERT_KEY });
      } catch {
        try {
          localStorage.setItem(localKey(user.id), String(MAX_VIEWS));
        } catch {
          /* noop */
        }
      }
      setDismissed(true);
    })();
  }, [limitReached, dismissed, user?.id]);


  if (!user?.id) return null;

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg alert-flash-glow">

          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <AlertTriangle className="h-5 w-5 text-amber-500" aria-hidden="true" />
              ATENÇÃO: VERIFIQUE SEU LIXO ELETRÔNICO
            </DialogTitle>
            <DialogDescription className="pt-2 text-sm leading-relaxed">
              Os e-mails enviados pelo sistema podem chegar na pasta{" "}
              <strong>Spam</strong> ou <strong>Lixo Eletrônico</strong> do seu
              Outlook. Para garantir o recebimento das notificações, verifique
              essa pasta e marque o e-mail como{" "}
              <strong>"NÃO É LIXO ELETRÔNICO"</strong>.
            </DialogDescription>
          </DialogHeader>

          {activeAlerts.length > 1 && (
            <div className="pt-1">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar alerta por título…"
                aria-label="Buscar alerta por título"
                className="w-full h-9 rounded-md border bg-background px-3 text-sm"
              />
              {search && (
                <ul className="mt-2 max-h-32 overflow-auto text-xs rounded-md border divide-y">
                  {activeAlerts
                    .filter((a) => a.title.toLowerCase().includes(search.toLowerCase()))
                    .map((a) => (
                      <li key={a.alert_key} className="px-2 py-1 flex justify-between">
                        <span>{a.title}</span>
                        <span className="text-muted-foreground">
                          {a.view_count}/{a.max_views}
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          )}

          {(status || wontShowAgain) && (
            <div
              role="status"
              aria-live="polite"
              data-testid="alert-limit-indicator"
              className={`text-xs rounded-md border px-2 py-1 ${
                wontShowAgain
                  ? "border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
                  : "text-muted-foreground border-transparent"
              }`}
            >
              {status && (
                <span>
                  Exibição {status.view_count} de {status.max_views}.{" "}
                </span>
              )}
              {dismissed
                ? "Você dispensou este aviso — ele não será mais exibido."
                : limitReached
                ? "Limite de exibições atingido — este aviso não será mais exibido automaticamente."
                : status
                ? `Restam ${status.max_views - status.view_count} exibição(ões).`
                : null}
            </div>
          )}


          <div className="flex items-center gap-3 py-2">
            <motion.span
              aria-hidden="true"
              className="text-3xl"
              animate={
                prefersReducedMotion
                  ? undefined
                  : { x: [0, 10, 0], rotate: [0, -5, 0] }
              }
              transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
            >
              👉
            </motion.span>
            <Button
              asChild
              size="lg"
              className="flex-1 font-semibold"
              onClick={() => setOpen(false)}
            >
              <a
                href={OUTLOOK_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Retirar e-mail do spam abrindo o Outlook em nova aba"
              >
                <ExternalLink className="mr-2 h-4 w-4" aria-hidden="true" />
                RETIRAR E-MAIL DO SPAM
              </a>
            </Button>
          </div>

          <p className="text-xs text-muted-foreground -mt-1">
            Após abrir o Outlook, selecione o e-mail do sistema e clique em{" "}
            <strong>"NÃO É LIXO ELETRÔNICO"</strong>.
          </p>

          <ol className="text-xs text-muted-foreground list-decimal list-inside space-y-1">
            <li>Clique em "RETIRAR E-MAIL DO SPAM".</li>
            <li>O Outlook abrirá na pasta Lixo Eletrônico.</li>
            <li>Selecione o e-mail enviado pelo sistema.</li>
            <li>Clique em "NÃO É LIXO ELETRÔNICO".</li>
            <li>Os próximos e-mails tendem a chegar na Caixa de Entrada.</li>
          </ol>

          <div className="flex flex-wrap gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setVideoOpen(true)}
            >
              <PlayCircle className="mr-2 h-4 w-4" aria-hidden="true" />
              Assistir vídeo
            </Button>
            <Button
              variant="ghost"
              size="sm"
              data-testid="dismiss-alert-btn"
              onClick={async () => {
                try {
                  await (supabase.rpc as any)("dismiss_user_alert", {
                    p_alert_key: ALERT_KEY,
                  });
                } catch {
                  try {
                    localStorage.setItem(localKey(user.id), String(MAX_VIEWS));
                  } catch {
                    /* noop */
                  }
                }
                setDismissed(true);
                setOpen(false);
              }}
            >
              Não mostrar novamente
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="ml-auto"
              onClick={() => setOpen(false)}
            >
              Entendi
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={videoOpen} onOpenChange={setVideoOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Como retirar e-mail do Spam no Outlook</DialogTitle>
          </DialogHeader>
          <div className="aspect-video w-full bg-black rounded overflow-hidden">
            <video
              src={VIDEO_URL}
              controls
              className="h-full w-full"
              onError={(e) => {
                const target = e.currentTarget;
                target.style.display = "none";
                const fallback = target.nextElementSibling as HTMLElement | null;
                if (fallback) fallback.style.display = "flex";
              }}
            />
            <div
              className="hidden h-full w-full items-center justify-center text-white text-sm p-4 text-center"
              role="status"
            >
              Vídeo de orientação em breve. Enquanto isso, siga o passo a passo
              acima.
            </div>
          </div>
          <Button variant="secondary" onClick={() => setVideoOpen(false)}>
            <X className="mr-2 h-4 w-4" aria-hidden="true" />
            Fechar
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
