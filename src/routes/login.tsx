import { useNavigate, useSearchParams, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { useState, useEffect, useRef } from "react";
import { Loader2, Eye, EyeOff, Shield, AlertTriangle } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

import { useBranding } from "@/hooks/use-branding";

export default function LoginComponent() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [ssoLoading, setSsoLoading] = useState(false);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (() => {
    const state = location.state as { from?: { pathname?: string; search?: string; hash?: string } } | null;
    if (state?.from?.pathname) {
      return `${state.from.pathname}${state.from.search ?? ""}${state.from.hash ?? ""}`;
    }
    const redirect = searchParams.get("redirect");
    if (redirect && redirect.startsWith("/")) return redirect;
    return "/dashboard";
  })();
  const { logoUrl, appName } = useBranding();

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

  // Auto-login: quando o usuário terminar de digitar (ou o navegador
  // preencher automaticamente) e-mail e senha válidos, dispara uma
  // contagem regressiva antes de enviar o formulário, permitindo cancelar.
  const AUTO_LOGIN_SECONDS = 3;
  const attemptedRef = useRef<Set<string>>(new Set());
  const cancelledRef = useRef<Set<string>>(new Set());
  const [autoCountdown, setAutoCountdown] = useState<number | null>(null);
  const [autoError, setAutoError] = useState<string | null>(null);

  const cancelAutoLogin = () => {
    const key = `${email}::${password}`;
    cancelledRef.current.add(key);
    setAutoCountdown(null);
  };

  // Cancela imediatamente a contagem regressiva quando o usuário
  // continua digitando (qualquer alteração em e-mail ou senha).
  const handleFieldChange = (setter: (v: string) => void) => (v: string) => {
    if (autoCountdown !== null) {
      cancelledRef.current.add(`${email}::${password}`);
      setAutoCountdown(null);
    }
    setter(v);
  };


  useEffect(() => {
    setAutoError(null);
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    const key = `${email}::${password}`;
    if (
      !emailValid ||
      password.length < 6 ||
      loading ||
      attemptedRef.current.has(key) ||
      cancelledRef.current.has(key)
    ) {
      setAutoCountdown(null);
      return;
    }

    setAutoCountdown(AUTO_LOGIN_SECONDS);
    const tick = setInterval(() => {
      setAutoCountdown((n) => (n === null ? null : n - 1));
    }, 1000);
    const done = setTimeout(() => {
      clearInterval(tick);
      if (cancelledRef.current.has(key) || attemptedRef.current.has(key)) return;
      attemptedRef.current.add(key);
      setAutoCountdown(null);
      handleLogin(undefined, true);
    }, AUTO_LOGIN_SECONDS * 1000);

    return () => {
      clearInterval(tick);
      clearTimeout(done);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email, password, loading]);

  const handleLogin = async (e?: React.FormEvent, isAuto = false) => {
    e?.preventDefault();
    if (loading) return;
    setLoading(true);
    setAutoError(null);

    // Audit: tentativa de login (útil para troubleshooting de auto-login).
    try {
      await supabase.from("user_audit_logs").insert({
        user_id: null,
        action: isAuto ? "auto_login_attempt" : "login_attempt",
        description: `Tentativa de login (${isAuto ? "automático" : "manual"}) para ${email} em ${new Date().toISOString()}`,
      });
    } catch { /* auditoria não deve bloquear login */ }

    try {
      const { data: profile } = await supabase
        .from("profiles")
        .select("status, email_confirmed, force_password_change")
        .eq("email", email)
        .maybeSingle();

      if (profile && !profile.email_confirmed) {
        toast.error("Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada.");
        navigate(`/verify-email?email=${encodeURIComponent(email)}`);
        setLoading(false);
        return;
      }

      if (profile && profile.status === "blocked") {
        throw new Error("Seu usuário está bloqueado. Entre em contato com o administrador.");
      }

      const { error } = await supabase.auth.signInWithPassword({ email, password });

      if (error) {
        if (error.message.includes("Email not confirmed")) {
          toast.error("Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada.");
          navigate(`/verify-email?email=${encodeURIComponent(email)}`);
          return;
        }
        throw error;
      }

      const { data: authUser } = await supabase.auth.getUser();
      if (authUser.user) {
        await supabase.from("user_audit_logs").insert({
          user_id: authUser.user.id,
          action: isAuto ? "auto_login_success" : "login",
          description: `Login ${isAuto ? "automático" : "manual"} realizado com sucesso em ${new Date().toISOString()}.`,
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
      navigate(redirectTo, { replace: true });
    } catch (error: any) {
      const friendly = error?.message?.includes("Invalid login")
        ? "E-mail ou senha inválidos. Verifique e tente novamente."
        : error?.message || "Não foi possível entrar. Tente novamente em instantes.";
      setAutoError(friendly);
      toast.error(friendly);
    } finally {
      setLoading(false);
    }
  };


  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/50 p-3 sm:p-4 overflow-y-auto">
      <Card className="w-full max-w-md my-4 sm:my-6">
        <CardHeader className="space-y-2 sm:space-y-3 p-4 sm:p-6">
          <motion.img
            src={logoUrl}
            alt={appName}
            className="h-20 sm:h-28 md:h-32 w-auto mx-auto object-contain"
            animate={(loading || ssoLoading) ? { rotate: 360 } : {}}
            transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
          />
          <CardTitle className="text-xl sm:text-2xl font-bold text-center">{appName}</CardTitle>
          <CardDescription className="text-center text-xs sm:text-sm">
            Entre com seu e-mail e senha institucional
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 p-4 sm:p-6 pt-0">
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

          {autoCountdown !== null && !loading && (
            <Alert className="mb-4 border-primary/40">
              <Loader2 className="h-4 w-4 animate-spin" />
              <AlertTitle>Entrando automaticamente…</AlertTitle>
              <AlertDescription className="flex items-center justify-between gap-2">
                <span>
                  Você será autenticado em <strong>{autoCountdown}s</strong>.
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={cancelAutoLogin}
                >
                  Continuar digitando
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {loading && (
            <Alert className="mb-4">
              <Loader2 className="h-4 w-4 animate-spin" />
              <AlertTitle>Autenticando…</AlertTitle>
              <AlertDescription>
                Verificando suas credenciais. Aguarde um instante.
              </AlertDescription>
            </Alert>
          )}

          {autoError && !loading && (
            <Alert variant="destructive" className="mb-4">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Não foi possível entrar</AlertTitle>
              <AlertDescription>{autoError}</AlertDescription>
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
                onChange={(e) => handleFieldChange(setEmail)(e.target.value)}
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
                  onChange={(e) => handleFieldChange(setPassword)(e.target.value)}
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

            <p className="text-[11px] text-center text-muted-foreground pt-1">
              Use sua conta corporativa <strong>@facom.com.br</strong> para acessar via login único.
            </p>

            <div className="text-sm text-center text-muted-foreground flex flex-col items-center justify-center gap-1 pt-2">
              <span>Cadastro de novos usuários temporariamente indisponível.</span>
              <Button
                variant="link"
                className="p-0 h-auto font-bold text-lg opacity-60 cursor-not-allowed"
                disabled
                aria-disabled="true"
                title="Cadastro desabilitado"
                type="button"
              >
                Cadastre-se
              </Button>
              <span className="text-[11px]">Solicite acesso ao administrador do sistema.</span>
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
          <div className="text-xs text-center text-muted-foreground">
            Central de Serviços FACOM — Todos os direitos reservados.
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
