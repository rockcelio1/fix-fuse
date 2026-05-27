import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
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
        <form onSubmit={handleLogin}>
          <CardContent className="space-y-4">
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
          </CardContent>
          <CardFooter className="flex flex-col space-y-4">
            <Button className="w-full" type="submit" disabled={loading}>
              {loading ? "Entrando..." : "Entrar"}
            </Button>
            <div className="relative w-full">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-2 text-muted-foreground">Ou continue com</span>
              </div>
            </div>
            <Button 
              variant="outline" 
              type="button" 
              className="w-full" 
              onClick={() => {
                supabase.auth.signInWithOAuth({
                  provider: 'azure',
                  options: {
                    scopes: 'offline_access openid profile email User.Read',
                    redirectTo: window.location.origin
                  }
                });
              }}
            >
              <svg className="mr-2 h-4 w-4" viewBox="0 0 23 23" fill="currentColor">
                <path d="M11.5 0H0v11.5h11.5V0zM23 0H11.5v11.5H23V0zM11.5 11.5H0V23h11.5V11.5zM23 11.5H11.5V23H23V11.5z" />
              </svg>
              Entrar com Microsoft 365
            </Button>
            <div className="text-sm text-center text-muted-foreground">
              Ainda não tem uma conta?{" "}
              <Button variant="link" className="p-0 h-auto font-normal" onClick={() => navigate({ to: "/register" })}>
                Cadastre-se
              </Button>
            </div>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
