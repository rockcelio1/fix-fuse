import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, ArrowLeft } from "lucide-react";
import { z } from "zod";

const verifyEmailSearchSchema = z.object({
  email: z.string().optional(),
});

export const Route = createFileRoute("/verify-email")({
  validateSearch: (search) => verifyEmailSearchSchema.parse(search),
  component: VerifyEmailComponent,
});

function VerifyEmailComponent() {
  const { email: emailParam } = Route.useSearch();
  const [email, setEmail] = useState(emailParam || "");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    if (emailParam) {
      setEmail(emailParam);
    }
  }, [emailParam]);

  useEffect(() => {
    let timer: number;
    if (cooldown > 0) {
      timer = window.setInterval(() => {
        setCooldown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      toast.error("Informe seu e-mail.");
      return;
    }
    if (code.length !== 6) {
      toast.error("O código deve ter 6 dígitos.");
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { action: "verify", email, code },
      });

      if (error || !data.success) throw new Error(data?.error || "Código inválido.");

      toast.success("E-mail confirmado com sucesso! Você já pode acessar o sistema.");
      navigate({ to: "/dashboard" });
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!email) {
      toast.error("Informe seu e-mail para reenviar o código.");
      return;
    }
    if (cooldown > 0) return;

    setResending(true);
    try {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { action: "resend", email },
      });

      if (error || !data.success) throw new Error(data?.error || "Erro ao reenviar código.");

      toast.success("Novo código enviado para seu e-mail.");
      setCooldown(60);
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl font-bold text-center">Confirmar E-mail</CardTitle>
          <CardDescription className="text-center">
            Informe o código de 6 dígitos enviado para seu e-mail para ativar sua conta.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleVerify}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="code">Código de Confirmação (6 dígitos)</Label>
              <Input
                id="code"
                type="text"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                className="text-center text-2xl tracking-[1em] font-bold"
                required
              />
            </div>
          </CardContent>
          <CardFooter className="flex flex-col space-y-4">
            <Button className="w-full" type="submit" disabled={loading}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Confirmar
            </Button>
            <div className="flex justify-between w-full">
              <Button 
                variant="ghost" 
                size="sm" 
                type="button" 
                onClick={() => navigate({ to: "/login" })}
                className="text-muted-foreground"
              >
                <ArrowLeft className="mr-2 h-4 w-4" /> Voltar ao Login
              </Button>
              <Button 
                variant="link" 
                size="sm" 
                type="button" 
                onClick={handleResend}
                disabled={cooldown > 0 || resending}
                className="p-0 h-auto font-normal"
              >
                {resending ? "Enviando..." : cooldown > 0 ? `Reenviar em ${cooldown}s` : "Reenviar código"}
              </Button>
            </div>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
