import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { createFileRoute } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/auth/callback")({
  component: AuthCallback,
});

function AuthCallback() {
  const navigate = useNavigate();

  useEffect(() => {
    const handleAuthCallback = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (error) throw error;
        if (!session) {
          navigate({ to: "/login" });
          return;
        }

        const user = session.user;
        const email = user.email;

        // Restriction check: Only @facom.com.br allowed
        if (!email?.toLowerCase().endsWith("@facom.com.br")) {
          await supabase.auth.signOut();
          toast.error("Acesso permitido somente para contas corporativas FACOM.");
          navigate({ to: "/login" });
          return;
        }

        // Profile handling
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .maybeSingle();

        if (profileError) {
          console.error("Profile fetch error:", profileError);
        }

        const fullName = user.user_metadata.full_name || user.user_metadata.name || email.split("@")[0];

        if (!profile) {
          // Create new profile
          const { error: insertError } = await supabase
            .from("profiles")
            .insert({
              id: user.id,
              email: email,
              full_name: fullName,
              is_active: true,
              last_login_at: new Date().toISOString(),
              provider: "azure"
            });

          if (insertError) {
            console.error("Profile creation error:", insertError);
          }

          // Assign default role 'solicitante'
          const { error: roleError } = await supabase
            .from("user_roles")
            .insert({
              user_id: user.id,
              role: "solicitante"
            });
            
          if (roleError) {
            console.error("Role assignment error:", roleError);
          }
        } else {
          // Update last login and provider
          await supabase
            .from("profiles")
            .update({ 
              last_login_at: new Date().toISOString(),
              full_name: profile.full_name || fullName, // Keep existing name or update if empty
              provider: "azure"
            })
            .eq("id", user.id);
        }

        toast.success(`Bem-vindo, ${fullName}!`);
        navigate({ to: "/dashboard" });
      } catch (error: any) {
        console.error("Auth callback error:", error);
        toast.error("Erro ao processar login. Verifique se o provider Azure está habilitado.");
        navigate({ to: "/login" });
      }
    };

    handleAuthCallback();
  }, [navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/50">
      <div className="text-center space-y-4">
        <Loader2 className="h-10 w-10 animate-spin mx-auto text-primary" />
        <h1 className="text-xl font-semibold">Processando autenticação...</h1>
        <p className="text-muted-foreground text-sm">Validando sua conta Microsoft</p>
      </div>
    </div>
  );
}
