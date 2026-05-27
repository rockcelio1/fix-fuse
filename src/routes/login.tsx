import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { MicrosoftIntegration } from "@/components/admin/MicrosoftIntegration";
import facomLogo from "@/assets/facom-logo.png";

export const Route = createFileRoute("/login")({
  component: LoginComponent,
});

function LoginComponent() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      toast.success("Bem-vindo ao CHAMADOS FACOM!");
      navigate({ to: "/" });
    } catch (error: any) {
      toast.error(error.message || "Verifique suas credenciais.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/50">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-3">
          <img src={facomLogo} alt="FACOM" className="h-20 w-20 mx-auto" />
          <CardTitle className="text-2xl font-bold text-center">CHAMADOS FACOM</CardTitle>
          <CardDescription className="text-center">
            Entre com seu e-mail e senha institucional
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button 
            variant="default" 
            type="button" 
            className="w-full bg-[#2F2F2F] hover:bg-[#1a1a1a] text-white py-6 text-lg font-semibold transition-all shadow-md flex items-center justify-center gap-3" 
            onClick={async () => {
              try {
                setLoading(true);
                // Check if SSO is active before initiating login
                const { data: ssoConfig, error: configError } = await supabase
                  .from("sso_settings")
                  .select("active, status")
                  .eq("domain", "facom.com.br")
                  .maybeSingle();

                if (configError) {
                  console.error("Config check error:", configError);
                }

                if (!ssoConfig || !ssoConfig.active || (ssoConfig.status !== 'active' && ssoConfig.status !== 'configured')) {
                  toast.error("SSO Microsoft ainda não está configurado.");
                  setLoading(false);
                  return;
                }

                const { data, error } = await supabase.auth.signInWithSSO({
                  domain: 'facom.com.br'
                });
                
                if (error) throw error;
                if (data?.url) {
                  window.location.href = data.url;
                }
              } catch (error: any) {
                console.error("SSO Error:", error);
                
                // Detailed diagnostic for AADSTS700016 as requested
                if (error.message?.includes("AADSTS700016") || error.description?.includes("AADSTS700016")) {
                  toast.error(
                    <div className="space-y-2">
                      <p className="font-bold">O Microsoft Entra ID não encontrou o aplicativo SAML pelo Entity ID informado.</p>
                      <p className="text-xs">Verifique no Entra ID se o aplicativo empresarial FACOM Service Desk possui exatamente este Identifier:</p>
                      <div className="bg-muted p-2 rounded text-[10px] space-y-1 font-mono">
                        <p>Identifier: https://rmdqzwqbdgatbjwdgzge.supabase.co/auth/v1/sso/saml/metadata</p>
                        <p>Reply URL: https://rmdqzwqbdgatbjwdgzge.supabase.co/auth/v1/sso/saml/acs</p>
                        <p>Tenant ID: 4239dd58-b43f-4ce6-b683-427b5122c559</p>
                      </div>
                      <p className="text-[10px]">Acesse Logon Único {"→"} SAML {"→"} Configuração básica e salve os dados acima.</p>
                    </div>,
                    { duration: 15000 }
                  );
                } else {
                  toast.error("Erro ao iniciar login SSO: " + (error.message || "Tente novamente mais tarde."));
                }
              } finally {
                setLoading(false);
              }
            }}
            disabled={loading}
          >
            {loading ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              <svg className="h-6 w-6" viewBox="0 0 23 23" fill="currentColor">
                <path d="M11.5 0H0v11.5h11.5V0z" fill="#f25022"/>
                <path d="M23 0H11.5v11.5H23V0z" fill="#7fbb00"/>
                <path d="M11.5 11.5H0V23h11.5V11.5z" fill="#00a4ef"/>
                <path d="M23 11.5H11.5V23H23V11.5z" fill="#ffb900"/>
              </svg>
            )}
            Entrar com Microsoft 365
          </Button>

          <div className="relative w-full py-2">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground font-medium">Ou use e-mail e senha</span>
            </div>
          </div>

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
              </div>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <Button className="w-full" type="submit" disabled={loading}>
              {loading ? "Entrando..." : "Entrar"}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="flex flex-col space-y-4">
          <div className="text-sm text-center text-muted-foreground">
            Ainda não tem uma conta?{" "}
            <Button variant="link" className="p-0 h-auto font-normal" onClick={() => navigate({ to: "/register" })}>
              Cadastre-se
            </Button>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
