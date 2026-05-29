import { useNavigate, useSearchParams } from "react-router-dom";
import { useState, useEffect } from "react";
import { Loader2, Eye, EyeOff, Shield, AlertTriangle, Apple } from "lucide-react";
import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

import facomLogo from "@/assets/logo-facom.jpg";

export default function LoginComponent() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resendingCode, setResendingCode] = useState(false);
  const [ssoLoading, setSsoLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const errorParam = searchParams.get("error");

  useEffect(() => {
    if (errorParam) {
      const errorMessages: Record<string, string> = {
        sso_failed: "Não foi possível concluir o login corporativo. Tente novamente ou use e-mail e senha.",
        domain_blocked: "Acesso permitido apenas para contas corporativas FACOM.",
        domain_not_allowed: "Acesso permitido apenas para contas corporativas FACOM.",
        user_blocked: "Seu usuário está bloqueado. Entre em contato com o administrador.",
        no_session: "Sessão não encontrada após o login corporativo.",
      };
      
      const message = errorMessages[errorParam] || "Ocorreu um erro ao tentar realizar o login.";
      toast.error(message);
    }
  }, [errorParam]);

  const handleSSOLogin = async () => {
    setSsoLoading(true);
    try {
      console.log("[sso] Starting SSO login flow for facom.com.br...");
      
      // Log attempt
      await supabase.from("auth_logs").insert({
        provider: 'sso',
        status: 'sso_start',
        event: 'sso_button_clicked',
        metadata: { domain: 'facom.com.br' }
      });

      const { data, error } = await supabase.auth.signInWithSSO({
        domain: 'facom.com.br',
        options: {
          // Point to the callback route
          redirectTo: `${window.location.origin}/auth/callback`,
        }
      });

      if (error) {
        if (error.message.includes("not configured")) {
          throw new Error("Login SSO ainda não está configurado. Use e-mail e senha ou procure o administrador.");
        }
        throw error;
      }

      if (data?.url) {
        console.log("[sso] Redirecting to SSO provider:", data.url);
        await supabase.from("auth_logs").insert({
          provider: 'sso',
          status: 'sso_redirect',
          event: 'sso_redirect_started',
          redirect_url: data.url,
          metadata: { url: data.url }
        });
        
        // Use window.location.assign for external redirects
        window.location.assign(data.url);
      } else {
        throw new Error("Não foi possível gerar a URL de redirecionamento SSO.");
      }
    } catch (error: any) {
      console.error("[sso] Failed to initiate SSO:", error);
      
      await supabase.from("auth_logs").insert({
        provider: 'sso',
        status: 'sso_failed_to_start',
        event: 'sso_callback_failed',
        error_message: error.message
      });

      toast.error(`Não foi possível iniciar o login corporativo. Use e-mail e senha ou tente novamente. ${error.message}`);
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

  const handleResendCode = async () => {
    if (!email) {
      toast.error("Informe seu e-mail para reenviar o código.");
      return;
    }
    setResendingCode(true);
    try {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { action: "resend", email },
      });
      if (error || !data.success) throw new Error(data?.error || "Erro ao reenviar código.");
      toast.success("Código de confirmação enviado para seu e-mail.");
      navigate(`/verify-email?email=${encodeURIComponent(email)}`);
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setResendingCode(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-3">
          <img src={facomLogo} alt="FACOM" className="h-20 w-auto mx-auto object-contain" />
          <CardTitle className="text-2xl font-bold text-center">CHAMADOS FACOM</CardTitle>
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
                   {errorParam === 'domain_blocked' 
                     ? "Acesso permitido apenas para contas @facom.com.br." 
                     : "Não foi possível realizar o login corporativo. Tente e-mail e senha."}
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
            <Button 
              variant="outline" 
              className="w-full h-12 border-primary/20 hover:bg-primary/5 hover:border-primary/40 transition-all font-bold group" 
              onClick={handleSSOLogin}
              disabled={loading || ssoLoading}
            >
              {ssoLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Redirecionando para login corporativo...
                </>
              ) : (
                <>
                  <Shield className="mr-2 h-5 w-5 text-primary group-hover:scale-110 transition-transform" />
                  Entrar com conta FACOM
                </>
              )}
            </Button>
            <p className="text-[10px] text-center text-muted-foreground">
              Use sua conta corporativa @facom.com.br para acessar via login único.
            </p>

            <Button
              variant="outline"
              className="w-full h-12 bg-black text-white hover:bg-black/90 hover:text-white border-black font-bold"
              onClick={async () => {
                setAppleLoading(true);
                try {
                  const result = await lovable.auth.signInWithOAuth("apple", {
                    redirect_uri: window.location.origin,
                  });
                  if (result.error) {
                    toast.error("Não foi possível entrar com Apple. Tente novamente.");
                    setAppleLoading(false);
                    return;
                  }
                  if (result.redirected) return;
                  navigate("/dashboard");
                } catch (err: any) {
                  toast.error(err?.message || "Erro ao entrar com Apple.");
                  setAppleLoading(false);
                }
              }}
              disabled={loading || ssoLoading || appleLoading}
            >
              {appleLoading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Apple className="mr-2 h-5 w-5" />
              )}
              Entrar com Apple
            </Button>

            <Button
              variant="outline"
              className="w-full h-12 bg-white text-gray-800 hover:bg-gray-50 border-gray-300 font-bold"
              onClick={async () => {
                setGoogleLoading(true);
                try {
                  const result = await lovable.auth.signInWithOAuth("google", {
                    redirect_uri: window.location.origin,
                  });
                  if (result.error) {
                    toast.error("Não foi possível entrar com Google. Tente novamente.");
                    setGoogleLoading(false);
                    return;
                  }
                  if (result.redirected) return;
                  navigate("/dashboard");
                } catch (err: any) {
                  toast.error(err?.message || "Erro ao entrar com Google.");
                  setGoogleLoading(false);
                }
              }}
              disabled={loading || ssoLoading || appleLoading || googleLoading}
            >
              {googleLoading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <svg className="mr-2 h-5 w-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
              )}
              Entrar com Google
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2">
            <Button 
              variant="ghost" 
              className="text-xs hover:bg-primary/5" 
              onClick={handleResendCode}
              disabled={resendingCode}
            >
              {resendingCode ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : null}
              Reenviar Código
            </Button>
            <Button 
              variant="ghost" 
              className="text-xs hover:bg-primary/5" 
              onClick={() => navigate(email ? `/verify-email?email=${encodeURIComponent(email)}` : "/verify-email")}
            >
              Informar Código
            </Button>
          </div>
        </CardContent>
        <CardFooter className="flex flex-col space-y-4">
          <div className="text-sm text-center text-muted-foreground">
            Ainda não tem uma conta?{" "}
            <Button variant="link" className="p-0 h-auto font-normal" onClick={() => navigate("/register")}>
              Cadastre-se
            </Button>
          </div>
          <div className="pt-4 border-t w-full">
            <p className="text-[10px] text-center text-muted-foreground uppercase tracking-widest font-bold">
              Autenticação FACOM Service Desk
            </p>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
