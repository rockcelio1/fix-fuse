import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export default function AuthCallback() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    const handleAuthCallback = async () => {
      try {
        console.log("[auth-callback] Processing authentication return...");
        
        await supabase.from("auth_logs").insert({
          provider: 'sso',
          status: 'sso_callback_received',
          event: 'sso_callback_received',
          metadata: { url: window.location.href }
        });

        // Wait a small bit to ensure client is ready
        await new Promise(resolve => setTimeout(resolve, 800));

        let { data: { session }, error: sessionError } = await supabase.auth.getSession();
        
        if (sessionError) throw sessionError;
        
        if (!session) {
          console.warn("[auth-callback] No session found, checking if we have tokens in URL...");
          
          if (window.location.href.includes('code=') || window.location.href.includes('access_token=')) {
            let attempts = 0;
            while (attempts < 15) {
              await new Promise(resolve => setTimeout(resolve, 500));
              const { data: retryData } = await supabase.auth.getSession();
              if (retryData.session) {
                session = retryData.session;
                break;
              }
              attempts++;
            }
          }
          
          if (!session) {
            console.error("[auth-callback] Final check: No session found");
            await supabase.from("auth_logs").insert({
              provider: 'sso',
              status: 'sso_callback_failed',
              event: 'sso_callback_failed',
              error_message: 'Sessão não encontrada após callback'
            });
            navigate("/login?error=no_session");
            return;
          }
        }

        const user = session.user;
        const email = user.email || "";

        await supabase.from("auth_logs").insert({
          user_id: user.id,
          provider: 'sso',
          email: email,
          status: 'sso_session_created',
          event: 'sso_session_created'
        });

        console.log(`[auth-callback] Authenticated as: ${email}`);

        // Domain validation - strictly @facom.com.br
        if (!email.toLowerCase().endsWith("@facom.com.br")) {
          console.error("[auth-callback] Unauthorized domain:", email);
          
          await supabase.from("auth_logs").insert({
            user_id: user.id,
            provider: 'sso',
            email: email,
            status: 'sso_domain_blocked',
            event: 'sso_domain_blocked',
            error_message: 'Acesso permitido apenas para contas corporativas FACOM.'
          });

          await supabase.auth.signOut();
          navigate("/login?error=domain_not_allowed");
          return;
        }

        // Check or create profile
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .maybeSingle();

        if (profileError) {
          console.error("[auth-callback] Profile fetch error:", profileError);
        }

        if (profile?.status === "blocked") {
          console.error("[auth-callback] User is blocked");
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
            .insert({
              id: user.id,
              ...profileData
            });
          
          if (insertError) throw insertError;

          await supabase.from("auth_logs").insert({
            user_id: user.id,
            provider: 'sso',
            email: email,
            status: 'sso_profile_created',
            event: 'sso_profile_created'
          });
        } else {
          console.log("[auth-callback] Updating existing profile...");
          const { error: updateError } = await supabase
            .from("profiles")
            .update(profileData)
            .eq("id", user.id);
          
          if (updateError) throw updateError;

          await supabase.from("auth_logs").insert({
            user_id: user.id,
            provider: 'sso',
            email: email,
            status: 'sso_profile_updated',
            event: 'sso_profile_updated'
          });
        }

        if (mounted) {
          toast.success("Login corporativo realizado com sucesso!");
          navigate("/dashboard");
        }
      } catch (err: any) {
        console.error("[auth-callback] Critical error:", err);
        
        await supabase.from("auth_logs").insert({
          provider: 'sso',
          status: 'sso_callback_failed',
          event: 'sso_callback_failed',
          error_message: err.message
        });

        if (mounted) {
          setError(err.message || "Erro desconhecido ao processar o login.");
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
