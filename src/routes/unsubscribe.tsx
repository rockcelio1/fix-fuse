import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertCircle, Loader2, MailX } from "lucide-react";

type State =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "confirm"; token: string }
  | { kind: "success"; email: string; already: boolean }
  | { kind: "error"; message: string };

export default function UnsubscribePage() {
  const [params] = useSearchParams();
  const token = params.get("token") || params.get("t") || "";
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    if (!token) setState({ kind: "missing" });
    else setState({ kind: "confirm", token });
  }, [token]);

  const confirmUnsubscribe = async () => {
    setState({ kind: "loading" });
    try {
      const { data, error } = await supabase.rpc("unsubscribe_email_by_token", {
        p_token: token,
      });
      if (error) throw error;
      const result = data as any;
      if (!result?.success) {
        setState({
          kind: "error",
          message:
            result?.error === "token_not_found"
              ? "Link de descadastro inválido ou expirado."
              : result?.error === "invalid_token"
              ? "Token inválido."
              : "Não foi possível processar o descadastro.",
        });
        return;
      }
      setState({
        kind: "success",
        email: result.email,
        already: Boolean(result.already_unsubscribed),
      });
    } catch (err: any) {
      setState({
        kind: "error",
        message: err?.message || "Erro inesperado ao processar o descadastro.",
      });
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md glass-card border-primary/10">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MailX className="w-5 h-5 text-primary" />
            Descadastro de E-mails
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {state.kind === "loading" && (
            <div className="flex flex-col items-center gap-2 py-6 text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin" />
              <p className="text-sm">Processando...</p>
            </div>
          )}

          {state.kind === "missing" && (
            <div className="flex flex-col items-center gap-2 py-6 text-destructive">
              <AlertCircle className="w-8 h-8" />
              <p className="text-sm text-center">
                Link inválido. Acesse esta página através do botão de
                descadastro contido em um e-mail enviado pelo FACOM Service
                Desk.
              </p>
            </div>
          )}

          {state.kind === "confirm" && (
            <>
              <p className="text-sm text-muted-foreground">
                Confirme que deseja parar de receber notificações automáticas do
                FACOM Service Desk neste endereço de e-mail.
              </p>
              <Button onClick={confirmUnsubscribe} className="w-full">
                Confirmar descadastro
              </Button>
              <p className="text-[11px] text-muted-foreground">
                Você ainda receberá comunicações obrigatórias relacionadas à
                segurança da sua conta.
              </p>
            </>
          )}

          {state.kind === "success" && (
            <div className="flex flex-col items-center gap-2 py-4">
              <CheckCircle2 className="w-10 h-10 text-green-500" />
              <p className="text-sm font-medium text-center">
                {state.already
                  ? "Este e-mail já estava descadastrado."
                  : "Descadastro concluído com sucesso."}
              </p>
              <p className="text-xs text-muted-foreground break-all text-center">
                {state.email}
              </p>
            </div>
          )}

          {state.kind === "error" && (
            <div className="flex flex-col items-center gap-2 py-4">
              <AlertCircle className="w-8 h-8 text-destructive" />
              <p className="text-sm text-destructive text-center">
                {state.message}
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
