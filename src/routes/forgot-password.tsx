import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, ArrowLeft, AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [isValidEmail, setIsValidEmail] = useState(false);
  const [checkingEmail, setCheckingEmail] = useState(false);
  const [showQuotaDialog, setShowQuotaDialog] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [countdown, setCountdown] = useState(15);
  const navigate = useNavigate();

  useEffect(() => {
    const checkEmail = async () => {
      if (email.length < 5 || !email.includes("@")) {
        setIsValidEmail(false);
        return;
      }

      setCheckingEmail(true);
      try {
        const { data } = await supabase.functions.invoke("auth-v2", {
          body: { 
            action: "check-availability", 
            email: email.trim().toLowerCase() 
          },
        });
        
        setIsValidEmail(!!data?.emailExists);
      } catch (err) {
        console.error("Erro ao verificar e-mail:", err);
        setIsValidEmail(false);
      } finally {
        setCheckingEmail(false);
      }
    };

    const timer = setTimeout(checkEmail, 500);
    return () => clearTimeout(timer);
  }, [email]);

  useEffect(() => {
    let timer: number;
    if (showQuotaDialog && countdown > 0) {
      timer = window.setInterval(() => {
      setCountdown((prev) => prev - 1);
      }, 1000);
    } else if (showQuotaDialog && countdown === 0) {
      setShowQuotaDialog(false);
      setShowConfirmDialog(true);
    }
    return () => clearInterval(timer);
  }, [showQuotaDialog, countdown]);

  const handleInitialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !isValidEmail) return;

    setLoading(true);
    try {
      // Check quota before showing dialog
      const { data, error } = await supabase.rpc('check_recovery_quota', { user_email: email });
      
      if (error) throw error;
      
      const result = data as { success: boolean; error?: string };
      if (!result.success) {
        toast.error(result.error || "Limite de solicitações atingido.");
        setLoading(false);
        return;
      }

      setCountdown(15);
      setShowQuotaDialog(true);
    } catch (error: any) {
      toast.error(error.message);
      setLoading(false);
    }
  };

  const handleFinalSubmit = async () => {
    setLoading(true);
    setShowConfirmDialog(false);
    try {
      // Increment quota and send email
      await supabase.rpc('increment_recovery_quota', { user_email: email.trim().toLowerCase() });

      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { action: "forgot-password", email: email.trim().toLowerCase() },
      });

      if (error || !data.success) throw new Error(data?.error || "Erro ao solicitar recuperação.");

      toast.success("Código de recuperação enviado para seu e-mail.");
      navigate(`/reset-password?email=${encodeURIComponent(email.trim().toLowerCase())}`);
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setShowConfirmDialog(false);
    toast.info("Agradecemos a compreensão!");
    navigate("/login");
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Recuperar Senha</CardTitle>
          <CardDescription>
            Informe seu e-mail para receber um código de recuperação.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleInitialSubmit}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <div className="relative">
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  required
                  className={!isValidEmail && email.length > 5 && !checkingEmail ? "border-red-500" : ""}
                />
                {checkingEmail && (
                  <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
                )}
              </div>
              {!isValidEmail && email.length > 5 && !checkingEmail && (
                <p className="text-xs text-red-500">Este e-mail não foi encontrado no sistema.</p>
              )}
            </div>
          </CardContent>
          <CardFooter className="flex flex-col space-y-4">
            <Button 
              className="w-full" 
              type="submit" 
              disabled={loading || !isValidEmail || checkingEmail}
            >
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Enviar Código"}
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => navigate("/login")} type="button">
              <ArrowLeft className="mr-2 h-4 w-4" /> Voltar ao Login
            </Button>
          </CardFooter>
        </form>
      </Card>

      <Dialog open={showQuotaDialog} onOpenChange={setShowQuotaDialog}>
        <DialogContent className="sm:max-w-md pointer-events-none">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
              Aviso Importante
            </DialogTitle>
            <DialogDescription className="text-base pt-4 space-y-4 text-foreground">
              <p>
                Devido à quantidade restrita de envios de e-mail pelo sistema, disponibilizamos somente 1 envio de código por dia e no total, 2 envios por mês.
              </p>
              <p className="font-semibold">
                Agradecemos a compreensão!
              </p>
              <div className="flex justify-center pt-6">
                <div className="bg-muted rounded-full w-16 h-16 flex items-center justify-center text-2xl font-bold text-primary animate-pulse">
                  {countdown}
                </div>
              </div>
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>

      <Dialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-center">Confirmar Envio</DialogTitle>
            <DialogDescription className="text-center pt-4 text-foreground text-lg">
              Deseja que o código seja enviado para o seu e-mail agora?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-row justify-center gap-4 sm:justify-center pt-6">
            <Button 
              variant="outline" 
              onClick={handleCancel}
              className="w-24 border-destructive text-destructive hover:bg-destructive hover:text-white"
            >
              Não
            </Button>
            <Button 
              onClick={handleFinalSubmit}
              className="w-24 bg-green-600 hover:bg-green-700 text-white"
            >
              Sim
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
