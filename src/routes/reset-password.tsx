import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Eye, EyeOff, ShieldAlert, CheckCircle2 } from "lucide-react";
import { PasswordRequirements, isPasswordValid } from "@/components/auth/PasswordRequirements";
import { useCurrentUser } from "@/hooks/use-current-user";


export default function ResetPasswordPage() {
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const emailParam = queryParams.get("email") || "";

  const [email, setEmail] = useState(emailParam);
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [forced, setForced] = useState(false);
  const navigate = useNavigate();
  const { refresh: refreshCurrentUser } = useCurrentUser();

  // Detecta se o usuário está autenticado e se a troca é forçada
  useEffect(() => {
    let mounted = true;
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!mounted) return;
      if (data.user) {
        setSessionUserId(data.user.id);
        if (data.user.email && !email) setEmail(data.user.email);
        const { data: profile } = await supabase
          .from("profiles")
          .select("force_password_change")
          .eq("id", data.user.id)
          .maybeSingle();
        if (profile?.force_password_change) setForced(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const validate = () => {
    if (!isPasswordValid(newPassword)) {
      toast.error("A senha não atende a todos os requisitos.");
      return false;
    }
    if (newPassword !== confirmPassword) {
      toast.error("As senhas não coincidem.");
      return false;
    }
    return true;
  };


  const translateAuthError = (error: any): string => {
    const code = error?.code || error?.error_code;
    const msg: string = error?.message || "";
    if (code === "same_password" || /different from the old password/i.test(msg)) {
      return "A nova senha precisa ser diferente da sua senha atual. Escolha uma senha que você ainda não usou nesta conta.";
    }
    if (code === "weak_password" || /weak.?password/i.test(msg)) {
      return "Senha muito fraca ou já vazada em incidentes públicos. Use uma combinação mais forte e única.";
    }
    if (code === "over_request_rate_limit" || /rate limit/i.test(msg)) {
      return "Muitas tentativas em pouco tempo. Aguarde alguns segundos e tente novamente.";
    }
    if (/session.*(missing|expired|not.?found)/i.test(msg)) {
      return "Sua sessão expirou. Faça login novamente para alterar a senha.";
    }
    return msg || "Não foi possível alterar a senha. Tente novamente.";
  };

  const handleAuthenticatedChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;

      if (sessionUserId) {
        // Usa RPC SECURITY DEFINER porque o trigger prevent_profile_privilege_escalation
        // impede o próprio usuário de alterar diretamente force_password_change.
        const { error: rpcError } = await supabase.rpc("clear_own_force_password_change" as any);
        if (rpcError) {
          console.warn("[reset-password] clear_own_force_password_change failed:", rpcError);
        }

        await supabase.from("user_audit_logs").insert({
          user_id: sessionUserId,
          action: "password_changed",
          description: forced
            ? "Troca de senha obrigatória concluída."
            : "Senha alterada pelo próprio usuário.",
        });
      }

      // Desativa o bloqueio de saída ANTES de redirecionar — caso contrário,
      // o navegador exibe o alerta padrão ("É possível que as alterações não
      // tenham sido efetuadas") ao sair desta página.
      setForced(false);

      await refreshCurrentUser();

      // Mostra aviso centralizado e redireciona após breve confirmação visual.
      setSuccess(true);
      setTimeout(() => {
        navigate("/dashboard", { replace: true });
      }, 1500);
      return;
    } catch (error: any) {
      const friendly = translateAuthError(error);
      toast.error(friendly, { duration: 6000 });
      // Limpa os campos quando o erro for "mesma senha" para forçar nova escolha
      if (error?.code === "same_password" || /different from the old password/i.test(error?.message || "")) {
        setNewPassword("");
        setConfirmPassword("");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCodeReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { action: "reset-password", email, code, newPassword },
      });

      if (error || !data?.success) {
        throw new Error(data?.error || error?.message || "Não foi possível alterar a senha. Verifique o código e tente novamente.");
      }

      toast.success("Senha alterada com sucesso!");
      navigate("/login");
    } catch (error: any) {
      toast.error(translateAuthError(error), { duration: 6000 });
    } finally {
      setLoading(false);
    }
  };

  // Bloqueia o botão voltar quando a troca é obrigatória
  useEffect(() => {
    if (!forced) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [forced]);

  const isAuthenticated = !!sessionUserId;

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/50 p-4">
      {success && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 backdrop-blur-sm animate-in fade-in"
        >
          <div className="flex flex-col items-center gap-3 rounded-xl border bg-card px-8 py-6 shadow-2xl">
            <CheckCircle2 className="h-14 w-14 text-green-600" strokeWidth={2.5} />
            <p className="text-lg font-semibold text-foreground">Senha alterada com sucesso!</p>
            <p className="text-sm text-muted-foreground">Entrando no sistema...</p>
          </div>
        </div>
      )}
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {forced && <ShieldAlert className="h-5 w-5 text-destructive" />}
            {forced ? "Troca de Senha Obrigatória" : "Nova Senha"}
          </CardTitle>
          <CardDescription>
            {forced
              ? "Por motivos de segurança, é necessário definir uma nova senha antes de continuar."
              : isAuthenticated
                ? "Defina sua nova senha."
                : "Informe o código recebido e sua nova senha."}
          </CardDescription>
        </CardHeader>
        <form onSubmit={isAuthenticated ? handleAuthenticatedChange : handleCodeReset}>
          <CardContent className="space-y-4">
            {!isAuthenticated && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="email">E-mail</Label>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="code">Código de 6 dígitos</Label>
                  <Input
                    id="code"
                    type="text"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                    required
                  />
                </div>
              </>
            )}
            <div className="space-y-2">
              <Label htmlFor="password">Nova Senha</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirmar Nova Senha</Label>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  type={showConfirm ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm(!showConfirm)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label={showConfirm ? "Ocultar confirmação" : "Mostrar confirmação"}
                >
                  {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <PasswordRequirements password={newPassword} confirmPassword={confirmPassword} />
          </CardContent>
          <CardFooter className="flex flex-col gap-2">
            <Button
              className="w-full"
              type="submit"
              disabled={loading || !isPasswordValid(newPassword) || newPassword !== confirmPassword}
            >
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Alterar Senha"}
            </Button>

            {forced && (
              <p className="text-[10px] text-center text-muted-foreground">
                Você não conseguirá acessar o sistema enquanto não definir uma nova senha.
              </p>
            )}
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
