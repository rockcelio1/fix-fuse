import { useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, Eye, EyeOff, AlertCircle } from "lucide-react";
import { formatPhoneInput, unmask } from "@/utils/masks";

import logoFacom from "@/assets/logo-facom-transparent.png";

export default function RegisterComponent() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [emailInUse, setEmailInUse] = useState(false);
  const [phoneInUse, setPhoneInUse] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!email || email.length < 5) {
      setEmailInUse(false);
    }
  }, [email]);

  useEffect(() => {
    if (!phone || phone.length < 10) {
      setPhoneInUse(false);
    }
  }, [phone]);

  useEffect(() => {
    const timer = setTimeout(async () => {
      const emailToCheck = email.length > 5 ? email : null;
      const phoneToCheck = phone.length > 10 ? phone : null;
      
      if (!emailToCheck && !phoneToCheck) return;

      try {
        const { data } = await supabase.functions.invoke("auth-v2", {
          body: { 
            action: "check-availability", 
            email: emailToCheck, 
            phone: phoneToCheck 
          },
        });
        
        if (data?.success) {
          if (emailToCheck) setEmailInUse(data.emailExists);
          if (phoneToCheck) setPhoneInUse(data.phoneExists);
        }
      } catch (error) {
        console.error("Erro ao verificar disponibilidade:", error);
      }
    }, 600);

    return () => clearTimeout(timer);
  }, [email, phone]);


  const passwordRequirements = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[!@#$%^&*(),.?":{}|<>]/.test(password),
  };

  const isPasswordValid = Object.values(passwordRequirements).every(Boolean);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (fullName.trim().length < 12) {
      toast.error("O nome completo deve ter pelo menos 12 caracteres.");
      return;
    }

    if (!isPasswordValid) {
      toast.error("A senha não atende aos requisitos mínimos.");
      return;
    }

    if (password !== confirmPassword) {
      toast.error("As senhas não coincidem.");
      return;
    }

    if (emailInUse || phoneInUse) {
      toast.error("Por favor, corrija os campos marcados antes de prosseguir.");
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { 
          action: "register", 
          email, 
          password, 
          fullName, 
          phone: unmask(phone) 
        },
      });

      if (error) throw new Error(error.message || "Erro ao criar conta.");

      if (!data?.success) {
        if (data?.code === "email_already_registered") {
          toast.error(data.error || "Este e-mail já está cadastrado.", {
            action: { label: "Entrar", onClick: () => navigate("/login") },
            duration: 10000,
          });
          return;
        }
        throw new Error(data?.error || "Erro ao criar conta.");
      }

      if (data.emailSent === false) {
        toast.success("Cadastro realizado com sucesso!", {
          description:
            data.warning ||
            "Não conseguimos enviar o e-mail de confirmação agora. Na próxima tela, aguarde alguns minutos e clique em Reenviar Código.",
          duration: 12000,
        });
        navigate(`/verify-email?email=${encodeURIComponent(email)}&emailWarning=1`);
        return;
      }

      toast.success(
        data.reused
          ? "Já havia um cadastro pendente. Reenviamos um novo código para o seu e-mail."
          : "Cadastro realizado com sucesso! Enviamos um código para confirmar seu e-mail."
      );
      navigate(`/verify-email?email=${encodeURIComponent(email)}`);
    } catch (error: any) {
      toast.error(error.message || "Erro ao criar conta.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-3">
          <img
            src={logoFacom}
            alt="FACOM"
            className="mx-auto h-20 w-auto object-contain"
          />
          <CardTitle className="text-2xl font-bold text-center">Criar Conta</CardTitle>
          <CardDescription className="text-center">
            Cadastre-se para acessar a Central de Chamados FACOM
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleRegister}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="fullName">Nome Completo</Label>
              <Input
                id="fullName"
                placeholder="Seu nome completo"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                type="email"
                placeholder="exemplo@facom.local"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className={emailInUse ? "border-destructive ring-destructive" : ""}
              />
              {emailInUse && (
                <p className="text-xs font-medium text-destructive flex items-center gap-1">
                  <AlertCircle className="h-3 w-3" /> Este e-mail já está cadastrado.
                </p>
              )}

            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Telefone</Label>
              <Input
                id="phone"
                placeholder="(00) 00000-0000"
                value={phone}
                onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
                required
                className={phoneInUse ? "border-destructive ring-destructive" : ""}
              />
              {phoneInUse && (
                <p className="text-xs font-medium text-destructive flex items-center gap-1">
                  <AlertCircle className="h-3 w-3" /> Este telefone já está cadastrado.
                </p>
              )}

            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Senha</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`pr-10 ${isPasswordValid ? "border-green-500 ring-green-500 focus-visible:ring-green-500" : ""}`}
                  required
                  disabled={emailInUse || phoneInUse}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  disabled={emailInUse || phoneInUse}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px] mt-1">
                <p className={passwordRequirements.length ? "text-green-600 font-medium" : "text-muted-foreground"}>
                  • Mínimo 8 caracteres
                </p>
                <p className={passwordRequirements.upper ? "text-green-600 font-medium" : "text-muted-foreground"}>
                  • Letra maiúscula
                </p>
                <p className={passwordRequirements.number ? "text-green-600 font-medium" : "text-muted-foreground"}>
                  • Número
                </p>
                <p className={passwordRequirements.special ? "text-green-600 font-medium" : "text-muted-foreground"}>
                  • Caractere especial
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirmar Senha</Label>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={`pr-10 ${confirmPassword && password === confirmPassword ? "border-green-500 ring-green-500 focus-visible:ring-green-500" : ""}`}
                  required
                  disabled={emailInUse || phoneInUse}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  disabled={emailInUse || phoneInUse}
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

          </CardContent>
          <CardFooter className="flex flex-col space-y-4">
            <Button className="w-full" type="submit" disabled={loading || emailInUse || phoneInUse}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Cadastrar
            </Button>

            <div className="text-sm text-center text-muted-foreground">
              Já tem uma conta?{" "}
              <Button variant="link" className="p-0 h-auto font-normal" onClick={() => navigate("/login")}>
                Entrar
              </Button>
            </div>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}