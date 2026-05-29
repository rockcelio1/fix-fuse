import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export default function AuthCallback() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    let mounted = true;

    const handleAuthCallback = async () => {
      try {
        console.log("[auth-callback] Processing authentication return...");
        
        // Wait a small bit to ensure client is ready
        await new Promise(resolve => setTimeout(resolve, 500));

        const { data, error: sessionError } = await supabase.auth.getSession();
        
        if (sessionError) throw sessionError;
        
        if (!data.session) {
          console.warn("[auth-callback] No session found, checking if we have tokens in URL...");
          
          // Fallback check: if there is no session but we have a code or hash, 
          // wait a bit more as the client might be processing it
          if (window.location.href.includes('code=') || window.location.href.includes('access_token=')) {
            console.log("[auth-callback] Tokens detected, waiting for session...");
            // Polling for session for up to 5 seconds
            let attempts = 0;
            while (attempts < 10) {
              await new Promise(resolve => setTimeout(resolve, 500));
              const { data: retryData } = await supabase.auth.getSession();
              if (retryData.session) {
                data.session = retryData.session;
                break;
              }
              attempts++;
            }
          }
          
          if (!data.session) {
            console.error("[auth-callback] Final check: No session found");
            navigate("/login?error=no_session");
            return;
          }
        }

        const user = data.session.user;
        const email = user.email || "";

        console.log(`[auth-callback] Authenticated as: ${email}`);

        // Domain validation
        if (!email.toLowerCase().endsWith("@facom.com.br") && !email.toLowerCase().endsWith("@gmail.com")) {
          console.error("[auth-callback] Unauthorized domain:", email);
          
          await supabase.from("auth_logs").insert({
            user_id: user.id,
            provider: 'sso',
            email: email,
            status: 'sso_domain_blocked',
            error_message: 'Acesso permitido apenas para contas corporativas FACOM.'
          });

          await supabase.auth.signOut();
          navigate("/login?error=domain_blocked");
          return;
        }

        // Check or create profile
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("id, status")
          .eq("id", user.id)
          .maybeSingle();

        if (profileError) {
          console.error("[auth-callback] Profile error:", profileError);
        }

        if (profile?.status === "blocked") {
          console.error("[auth-callback] User is blocked");
          await supabase.auth.signOut();
          navigate("/login?error=user_blocked");
          return;
        }

        // Log success
        await supabase.from("auth_logs").insert({
          user_id: user.id,
          provider: 'sso',
          email: email,
          status: 'sso_callback_success'
        });

        if (mounted) {
          toast.success("Login corporativo realizado com sucesso!");
          navigate("/dashboard");
        }
      } catch (err: any) {
        console.error("[auth-callback] Critical error:", err);
        
        if (mounted) {
          setError(err.message || "Erro desconhecido ao processar o login.");
          
          await supabase.from("auth_logs").insert({
            provider: 'sso',
            status: 'sso_callback_error',
            error_message: err.message
          });
        }
      }
    };

    handleAuthCallback();

    return () => {
      mounted = false;
    };
  }, [navigate]);

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-background">
        <div className="max-w-md w-full text-center space-y-6">
          <div className="p-6 bg-destructive/10 rounded-xl">
            <h2 className="text-xl font-bold text-destructive uppercase mb-2">Erro na Autenticação</h2>
            <p className="text-sm text-muted-foreground">{error}</p>
          </div>
          <div className="flex flex-col gap-2">
            <Button onClick={() => window.location.href = "/login"} variant="outline" className="w-full">
              Voltar para o Login
            </Button>
            <Button onClick={() => window.location.reload()} variant="ghost" className="w-full">
              <RefreshCw className="h-4 w-4 mr-2" />
              Tentar novamente
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center space-y-4 bg-muted/30">
      <Loader2 className="h-12 w-12 animate-spin text-primary" />
      <div className="text-center">
        <h2 className="text-xl font-bold facom-text-shimmer uppercase">Autenticando</h2>
        <p className="text-sm text-muted-foreground">Finalizando seu login corporativo...</p>
      </div>
    </div>
  );
}
