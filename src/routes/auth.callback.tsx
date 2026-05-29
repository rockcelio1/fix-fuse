import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, RefreshCw, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export default function AuthCallback() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [loadingStep, setLoadingStep] = useState("Iniciando...");

  useEffect(() => {
    let mounted = true;
    let timeoutId: number;

    const handleAuthCallback = async () => {
      try {
        console.log("[auth-callback] URL detected:", window.location.href);
        setLoadingStep("Processando retorno do servidor...");
        
        // Safety timeout - if it takes more than 15 seconds, something is wrong
        timeoutId = window.setTimeout(() => {
          if (mounted) {
            console.error("[auth-callback] Timeout reached");
            setError("O processo de autenticação demorou demais. Por favor, tente novamente.");
          }
        }, 15000);

        // Wait for Supabase to process the hash/code in the URL
        await new Promise(resolve => setTimeout(resolve, 1500));

        setLoadingStep("Verificando sessão...");
        let { data: { session }, error: sessionError } = await supabase.auth.getSession();
        
        if (sessionError) {
          console.error("[auth-callback] Session error:", sessionError);
          throw sessionError;
        }
        
        if (!session) {
          console.warn("[auth-callback] No session found initially, checking for code/token in URL...");
          setLoadingStep("Recuperando tokens da URL...");
          
          if (window.location.href.includes('code=') || window.location.href.includes('access_token=')) {
            let attempts = 0;
            while (attempts < 10) {
              await new Promise(resolve => setTimeout(resolve, 800));
              const { data: retryData } = await supabase.auth.getSession();
              if (retryData.session) {
                session = retryData.session;
                console.log("[auth-callback] Session recovered after attempt", attempts + 1);
                break;
              }
              attempts++;
            }
          }
        }

        if (!session) {
          console.error("[auth-callback] Final check: Still no session");
          await supabase.from("auth_logs").insert({
            provider: 'sso',
            status: 'sso_callback_failed',
            event: 'no_session_found',
            error_message: 'Sessão não encontrada após callback'
          });
          navigate("/login?error=no_session");
          return;
        }

        const user = session.user;
        const email = user.email || "";
        console.log("[auth-callback] User detected:", email);
        setLoadingStep(`Validando conta: ${email}`);

        // Domain validation
        if (!email.toLowerCase().endsWith("@facom.com.br")) {
          console.error("[auth-callback] Unauthorized domain:", email);
          await supabase.auth.signOut();
          navigate("/login?error=domain_not_allowed");
          return;
        }

        setLoadingStep("Sincronizando perfil...");
        
        // Check profile
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .maybeSingle();

        if (profile?.status === "blocked") {
          await supabase.auth.signOut();
          navigate("/login?error=user_blocked");
          return;
        }

        const profileData = {
          email: email,
          full_name: profile?.full_name || user.user_metadata?.full_name || user.user_metadata?.name || email.split('@')[0],
          role: profile?.role || 'solicitante',
          status: 'active',
          email_confirmed: true,
          provider: 'sso_facom',
          last_login_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };

        if (!profile) {
          console.log("[auth-callback] Creating new profile...");
          const { error: insertError } = await supabase
            .from("profiles")
            .insert({ id: user.id, ...profileData });
          if (insertError) throw insertError;
        } else {
          console.log("[auth-callback] Updating profile...");
          const { error: updateError } = await supabase
            .from("profiles")
            .update(profileData)
            .eq("id", user.id);
          if (updateError) throw updateError;
        }

        if (mounted) {
          window.clearTimeout(timeoutId);
          toast.success("Autenticação concluída!");
          navigate("/dashboard");
        }
      } catch (err: any) {
        console.error("[auth-callback] Fatal error:", err);
        if (mounted) {
          window.clearTimeout(timeoutId);
          setError(err.message || "Erro inesperado ao processar login.");
        }
      }
    };

    handleAuthCallback();

    return () => {
      mounted = false;
      window.clearTimeout(timeoutId);
    };
  }, [navigate]);

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-background">
        <div className="max-w-md w-full text-center space-y-6">
          <div className="p-8 bg-destructive/5 rounded-2xl border border-destructive/10">
            <AlertCircle className="h-12 w-12 text-destructive mx-auto mb-4" />
            <h2 className="text-xl font-bold text-destructive uppercase mb-2">Falha na Autenticação</h2>
            <p className="text-sm text-muted-foreground">{error}</p>
          </div>
          <div className="flex flex-col gap-3">
            <Button onClick={() => navigate("/login")} className="w-full h-12 font-bold">
              Voltar para o Login
            </Button>
            <Button onClick={() => window.location.reload()} variant="outline" className="w-full h-12">
              <RefreshCw className="h-4 w-4 mr-2" />
              Tentar Novamente
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center space-y-6 bg-muted/30">
      <div className="relative">
        <Loader2 className="h-16 w-16 animate-spin text-primary" />
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-2 h-2 bg-primary rounded-full animate-ping" />
        </div>
      </div>
      <div className="text-center space-y-2">
        <h2 className="text-2xl font-black facom-text-shimmer uppercase tracking-tighter">Autenticando</h2>
        <p className="text-sm font-medium text-muted-foreground animate-pulse">{loadingStep}</p>
      </div>
    </div>
  );
}
