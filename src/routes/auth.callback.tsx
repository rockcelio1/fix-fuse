import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function AuthCallback() {
  const navigate = useNavigate();

  useEffect(() => {
    const handleAuthCallback = async () => {
      try {
        console.log("[auth-callback] Processing authentication return...");
        
        const { data, error } = await supabase.auth.getSession();
        
        if (error) throw error;
        
        if (!data.session) {
          console.warn("[auth-callback] No session found");
          navigate("/login?error=no_session");
          return;
        }

        const user = data.session.user;
        const email = user.email || "";

        console.log(`[auth-callback] Authenticated as: ${email}`);

        // Domain validation
        if (!email.endsWith("@facom.com.br")) {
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

        toast.success("Login corporativo realizado com sucesso!");
        navigate("/dashboard");
      } catch (error: any) {
        console.error("[auth-callback] Critical error:", error);
        
        await supabase.from("auth_logs").insert({
          provider: 'sso',
          status: 'sso_callback_error',
          error_message: error.message
        });

        navigate("/login?error=sso_failed");
      }
    };

    handleAuthCallback();
  }, [navigate]);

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
