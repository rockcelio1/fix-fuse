import { useNavigate, useSearchParams } from "react-router-dom";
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
  // preencher automaticamente) e-mail e senha válidos, envia o formulário
  // sem exigir clique em "Entrar". Cada combinação só é tentada uma vez
  // para evitar loop em caso de credenciais incorretas.
  const attemptedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    if (!emailValid || password.length < 6 || loading) return;
    const key = `${email}::${password}`;
    if (attemptedRef.current.has(key)) return;
    const t = setTimeout(() => {
      if (attemptedRef.current.has(key)) return;
      attemptedRef.current.add(key);
      handleLogin();
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email, password, loading]);

  const handleLogin = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (loading) return;
    setLoading(true);

    try {
      const { data: profile, error: profileError } = await supabase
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

            <p className="text-[11px] text-center text-muted-foreground pt-1">
              Use sua conta corporativa <strong>@facom.com.br</strong> para acessar via login único.
            </p>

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
          <div className="text-xs text-center text-muted-foreground">
            Central de Serviços FACOM — Todos os direitos reservados.
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
