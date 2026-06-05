import { useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { useState, useEffect } from "react";
import { Loader2, Eye, EyeOff, Shield, AlertTriangle } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

import { useBranding } from "@/hooks/use-branding";

type PendingAction = "resend" | "inform" | null;

const QUOTA_STORAGE_KEY = "facom_password_recovery_usage";
const DAILY_LIMIT = 1;
const MONTHLY_LIMIT = 2;

function readUsage(email: string): number[] {
  try {
    const raw = localStorage.getItem(`${QUOTA_STORAGE_KEY}:${email.toLowerCase()}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeUsage(email: string, timestamps: number[]) {
  try {
    localStorage.setItem(
      `${QUOTA_STORAGE_KEY}:${email.toLowerCase()}`,
      JSON.stringify(timestamps),
    );
  } catch {
    /* ignore */
  }
}

function isSameDay(a: number, b: number) {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

function isSameMonth(a: number, b: number) {
  const da = new Date(a);
  const db = new Date(b);
  return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth();
}

export default function LoginComponent() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resendingCode, setResendingCode] = useState(false);
  const [ssoLoading, setSsoLoading] = useState(false);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { logoUrl, appName } = useBranding();

  // Pop-up de aviso sobre a cota de e-mails de recuperação.
  const [warnOpen, setWarnOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);

  // Pop-up exibido quando o limite diário/mensal já foi atingido.
  const [limitOpen, setLimitOpen] = useState(false);
  const [limitMessage, setLimitMessage] = useState("");

  const errorParam = searchParams.get("error");

  useEffect(() => {
    if (errorParam) {
      const errorMessages: Record<string, string> = {
        sso_failed: "Não foi possível concluir o login corporativo. Tente novamente ou use e-mail e senha.",
        domain_blocked: "Acesso permitido apenas para contas corporativas FACOM.",
        domain_not_allowed: "Acesso permitido apenas para contas corporativas FACOM.",
        sso_not_configured: "SSO corporativo ainda não está associado ao domínio facom.com.br.",
        user_blocked: "Seu usuário está bloqueado. Entre em contato com o administrador.",
        no_session: "Não foi possível concluir o login corporativo. Tente novamente ou use e-mail e senha.",
      };
      
      const message = errorMessages[errorParam] || "Ocorreu um erro ao tentar realizar o login.";
      toast.error(message, { duration: 5000 });
    }
  }, [errorParam]);

  const handleSSOLogin = async () => {
    if (ssoLoading) return; // Prevent duplicate clicks
    
    setSsoLoading(true);
    try {
      console.log("[sso] Starting SSO login flow for facom.com.br...");
      
      // Log starting attempt
      await supabase.from("auth_logs").insert({
        provider: 'sso',
        status: 'sso_button_clicked',
        event: 'sso_button_clicked',
        metadata: { 
          domain: 'facom.com.br',
          userAgent: navigator.userAgent,
          timestamp: new Date().toISOString()
        }
      });

      const { data, error } = await supabase.auth.signInWithSSO({
        domain: 'facom.com.br',
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        }
      });

      if (error) {
        console.error("[sso] signInWithSSO error:", error);
        
        await supabase.from("auth_logs").insert({
          provider: 'sso',
          status: 'sso_failed_to_start',
          event: 'sso_provider_missing',
          error_message: error.message,
          metadata: { 
            error_details: {
              message: error.message,
              status: error.status,
              name: error.name
            }
          }
        });

        if (error.message.toLowerCase().includes("not configured") || error.message.toLowerCase().includes("no sso provider")) {
          toast.error("SSO corporativo ainda não está associado ao domínio facom.com.br. Verifique a configuração SAML no painel administrativo.", { duration: 5000 });
          setSsoLoading(false);
          return;
        }
        
        toast.error("Não foi possível iniciar o login corporativo. Tente novamente ou use e-mail e senha.");
        setSsoLoading(false);
        return;
      }

      if (data?.url) {
        console.log("[sso] Redirecting to SSO provider:", data.url);
        
        await supabase.from("auth_logs").insert({
          provider: 'sso',
          status: 'sso_redirect_started',
          event: 'sso_redirect_started',
          redirect_url: data.url,
          metadata: { 
            url: data.url,
            step: 'before_window_assign'
          }
        });
        
        // Final log before leaving the page
        console.log("[sso] Navigating now...");
        
        window.location.assign(data.url);
      } else {
        const noUrlError = "Não foi possível obter o endereço de redirecionamento do login corporativo.";
        await supabase.from("auth_logs").insert({
          provider: 'sso',
          status: 'sso_callback_failed',
          event: 'sso_provider_missing',
          error_message: noUrlError
        });
        throw new Error(noUrlError);
      }
    } catch (error: any) {
      console.error("[sso] Failed to initiate SSO:", error);
      
      const errorMessage = error.message === "Não foi possível obter o endereço de redirecionamento do login corporativo."
        ? error.message
        : "Não foi possível iniciar o login corporativo. Tente novamente ou use e-mail e senha.";
      
      toast.error(errorMessage);
      setSsoLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      // First check if user is confirmed in our profiles table
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("status, email_confirmed, force_password_change")
        .eq("email", email)
        .maybeSingle();

      if (profile && !profile.email_confirmed) {
        toast.error("Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada e informe o código recebido.");
        navigate(`/verify-email?email=${encodeURIComponent(email)}`);
        setLoading(false);
        return;
      }

      if (profile && profile.status === "blocked") {
        throw new Error("Seu usuário está bloqueado. Entre em contato com o administrador.");
      }

      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        if (error.message.includes("Email not confirmed")) {
           toast.error("Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada.");
           navigate(`/verify-email?email=${encodeURIComponent(email)}`);
           return;
        }
        throw error;
      }

      // Log login activity
      const { data: authUser } = await supabase.auth.getUser();
      if (authUser.user) {
        await supabase.from("user_audit_logs").insert({
          user_id: authUser.user.id,
          action: "login",
          description: "Login realizado com sucesso.",
        });
        
        await supabase.from("profiles").update({
          last_login_at: new Date().toISOString()
        }).eq("id", authUser.user.id);
      }
      
      if (profile?.force_password_change) {
        toast.info("Por favor, altere sua senha inicial.");
        navigate("/reset-password");
        return;
      }

      toast.success("Bem-vindo ao CHAMADOS FACOM!");
      navigate("/dashboard");
    } catch (error: any) {
      toast.error(error.message || "Verifique suas credenciais.");
    } finally {
      setLoading(false);
    }
  };

  const requestRecoveryAction = (action: "resend" | "inform") => {
    if (!email) {
      toast.error("Informe seu e-mail antes de prosseguir.");
      return;
    }
    setPendingAction(action);
    setWarnOpen(true);
  };

  const performResend = async () => {
    setResendingCode(true);
    try {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { action: "resend", email },
      });
      if (error || !data?.success) throw new Error(data?.error || "Erro ao reenviar código.");

      const now = Date.now();
      const usage = readUsage(email);
      writeUsage(email, [...usage, now]);

      toast.success("Código de confirmação enviado para seu e-mail.");
      navigate(`/verify-email?email=${encodeURIComponent(email)}`);
    } catch (error: any) {
      toast.error(error.message || "Não foi possível reenviar o código agora.");
    } finally {
      setResendingCode(false);
    }
  };

  const handleConfirmWarning = async () => {
    setWarnOpen(false);
    const action = pendingAction;
    setPendingAction(null);
    if (!action) return;

    if (action === "inform") {
      // Apenas navega para a tela de inserir o código já recebido — não consome cota.
      navigate(`/verify-email?email=${encodeURIComponent(email)}`);
      return;
    }

    // action === "resend": aplica regra de 1x ao dia / 2x ao mês.
    const now = Date.now();
    const usage = readUsage(email);

    const usedToday = usage.some((ts) => isSameDay(ts, now));
    if (usedToday) {
      setLimitMessage(
        "Já foi utilizado o recurso do dia! Lembre-se: você tem direito a apenas 2 reenvios por mês.",
      );
      setLimitOpen(true);
      return;
    }

    const usedThisMonth = usage.filter((ts) => isSameMonth(ts, now)).length;
    if (usedThisMonth >= MONTHLY_LIMIT) {
      setLimitMessage(
        "Você já atingiu o limite de 2 reenvios neste mês. Aguarde o próximo mês ou procure o administrador.",
      );
      setLimitOpen(true);
      return;
    }

    await performResend();
  };


  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-3">
          <motion.img 
            src={logoUrl} 
            alt={appName} 
            className="h-32 w-auto mx-auto object-contain" 
            animate={(loading || ssoLoading) ? { rotate: 360 } : {}}
            transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
          />
          <CardTitle className="text-2xl font-bold text-center">{appName}</CardTitle>
          <CardDescription className="text-center">
            Entre com seu e-mail e senha institucional
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {errorParam && (
             <Alert variant="destructive" className="mb-4">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Erro de Autenticação</AlertTitle>
                <AlertDescription>
                   {errorParam === 'domain_blocked' || errorParam === 'domain_not_allowed'
                     ? "Acesso permitido apenas para contas corporativas FACOM (@facom.com.br)." 
                     : errorParam === 'sso_not_configured'
                     ? "SSO corporativo ainda não está configurado para o domínio facom.com.br."
                     : "Não foi possível concluir o login corporativo. Tente novamente ou use e-mail e senha."}
                </AlertDescription>
             </Alert>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                type="email"
                placeholder="exemplo@facom.local"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Senha</Label>
                <Button 
                  variant="link" 
                  className="px-0 h-auto font-normal text-xs" 
                  type="button"
                  onClick={() => navigate("/forgot-password")}
                >
                  Esqueceu a senha?
                </Button>
              </div>

              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <Button className="w-full" type="submit" disabled={loading}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Entrar"}
            </Button>

            {/* Texto reposicionado conforme determinação do administrador: abaixo do botão Entrar. */}
            <p className="text-[11px] text-center text-muted-foreground pt-1">
              Use sua conta corporativa <strong>@facom.com.br</strong> para acessar via login único.
            </p>

            {/* Botões de recuperação habilitados, com regra de cota (1x/dia, 2x/mês). */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                className="text-xs w-full border-primary/40 hover:bg-primary/5"
                onClick={() => requestRecoveryAction("resend")}
                disabled={resendingCode}
              >
                {resendingCode ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : null}
                Reenviar Código
              </Button>
              <Button
                type="button"
                variant="outline"
                className="text-xs w-full border-primary/40 hover:bg-primary/5"
                onClick={() => requestRecoveryAction("inform")}
              >
                Informar Código
              </Button>
            </div>

            <div className="text-sm text-center text-muted-foreground flex items-center justify-center gap-2 pt-2">
              Ainda não tem uma conta?{" "}
              <Button 
                variant="link" 
                className="p-0 h-auto font-bold text-lg" 
                onClick={() => navigate("/register")}
              >
                <motion.span
                  animate={{ 
                    opacity: [1, 0.5, 1],
                    scale: [1, 1.05, 1]
                  }}
                  transition={{ 
                    repeat: Infinity, 
                    duration: 1.2, 
                    ease: "easeInOut" 
                  }}
                >
                  Cadastre-se
                </motion.span>
              </Button>
            </div>
          </form>

          <div className="relative py-4">
            <div className="absolute inset-0 flex items-center">
              <Separator className="w-full" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">ou</span>
            </div>
          </div>

          <div className="space-y-3">
            <div className="relative">
              <Button 
                variant="outline" 
                className="w-full h-12 border-primary/20 opacity-50 grayscale cursor-not-allowed transition-all font-bold" 
                disabled={true}
              >
                <Shield className="mr-2 h-5 w-5 text-muted-foreground" />
                Entrar com conta FACOM
                <span className="ml-2 bg-primary text-primary-foreground px-1.5 py-0.5 text-[8px] font-bold rounded">
                  EM BREVE
                </span>
              </Button>
            </div>
          </div>

        </CardContent>
        <CardFooter className="flex flex-col space-y-4">
          <div className="pt-4 border-t w-full">
            <p className="text-[10px] text-center text-muted-foreground uppercase tracking-widest font-bold">
              Autenticação FACOM Service Desk
            </p>
          </div>
        </CardFooter>
      </Card>

      {/* Pop-up de aviso (bordas piscando em laranja) sobre cota de e-mails. */}
      <Dialog open={warnOpen} onOpenChange={setWarnOpen}>
        <DialogContent className="animate-pulse-orange-border sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-orange-600 text-xl">
              <AlertTriangle className="h-6 w-6" /> Atenção!
            </DialogTitle>
            <DialogDescription className="text-foreground/90 text-sm leading-relaxed pt-2">
              Devido a um número reduzido de e-mails que podem ser enviados, informo que você
              tem direito a pressionar <strong>1 vez no dia</strong> e
              <strong> 2 vezes no mês</strong>, para ser informado do código para
              redefinir a senha.
              <br />
              <br />
              Grato pela compreensão!
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => { setWarnOpen(false); setPendingAction(null); }}>
              Cancelar
            </Button>
            <Button onClick={handleConfirmWarning} disabled={resendingCode}>
              {resendingCode ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Entendi, continuar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pop-up exibido quando o usuário já consumiu a cota. */}
      <Dialog open={limitOpen} onOpenChange={setLimitOpen}>
        <DialogContent className="animate-pulse-orange-border sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-orange-600 text-xl">
              <AlertTriangle className="h-6 w-6" /> Atenção!
            </DialogTitle>
            <DialogDescription className="text-foreground/90 text-sm leading-relaxed pt-2">
              {limitMessage}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setLimitOpen(false)}>Ok, entendi</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
