import { useEffect, useState } from "react";
import { AlertCircle, Loader2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Props {
  notFound: boolean;
  permissionDenied: boolean;
  authLoading: boolean;
  errorMessage?: string;
  onRetry: () => void;
  onBack: () => void;
}

/**
 * Tela de erro/permissão para o carregamento do chamado.
 * - Se a autenticação ainda está em andamento, faz retentativa automática
 *   com contagem regressiva visível e botão "Tentar novamente".
 * - Diferencia "não encontrado", "sem permissão" e erro genérico.
 */
export function TicketLoadError({
  notFound,
  permissionDenied,
  authLoading,
  errorMessage,
  onRetry,
  onBack,
}: Props) {
  const [countdown, setCountdown] = useState(authLoading ? 5 : 0);

  useEffect(() => {
    if (!authLoading) return;
    setCountdown(5);
    const t = window.setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          window.clearInterval(t);
          onRetry();
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [authLoading, onRetry]);

  if (authLoading) {
    return (
      <div className="p-10 max-w-xl mx-auto">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
              Autenticando…
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              Estamos concluindo sua autenticação para abrir o chamado.
              Nova tentativa em <span className="font-semibold">{countdown}s</span>.
            </p>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" onClick={onBack}>Ir para meus chamados</Button>
              <Button onClick={onRetry}>Tentar novamente agora</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (permissionDenied) {
    return (
      <div className="p-10 max-w-xl mx-auto">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-amber-600">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              Você não tem permissão para acessar este chamado
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              Este chamado pertence a outro departamento ou usuário. Somente o
              solicitante, o técnico atribuído, coordenadores e administradores
              podem visualizá-lo.
            </p>
            <p>
              Se você precisa acessar, solicite liberação ao coordenador do
              departamento responsável ou a um administrador do sistema.
            </p>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" onClick={onBack}>Ir para meus chamados</Button>
              <Button
                onClick={() =>
                  (window.location.href =
                    "mailto:suporte@facom.com.br?subject=Solicita%C3%A7%C3%A3o%20de%20acesso%20a%20chamado")
                }
              >
                Solicitar acesso
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-10 max-w-xl mx-auto">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
            {notFound ? "Chamado não encontrado" : "Não foi possível carregar o chamado"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            {notFound
              ? "O link do e-mail aponta para um chamado que não existe mais ou você não tem permissão para acessá-lo."
              : "Ocorreu um erro ao carregar este chamado. Tente novamente em instantes."}
          </p>
          {errorMessage && !notFound ? (
            <p className="text-xs text-muted-foreground/80">Detalhe técnico: {errorMessage}</p>
          ) : null}
          <div className="flex gap-2 pt-2">
            <Button variant="outline" onClick={onBack}>Ir para meus chamados</Button>
            <Button onClick={onRetry}>Tentar novamente</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
