import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrentUser } from "@/hooks/use-current-user";
import { User, Bell, Shield, Palette } from "lucide-react";

export const Route = createFileRoute("/settings" as any)({
  component: SettingsPage,
});

function SettingsPage() {
  const { user } = useCurrentUser();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Configurações</h1>
        <p className="text-muted-foreground">
          Gerencie as preferências da sua conta e do sistema.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <User className="h-5 w-5 text-primary" />
              <CardTitle>Perfil</CardTitle>
            </div>
            <CardDescription>
              Suas informações pessoais e de contato.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-1">
              <span className="text-sm font-medium text-muted-foreground">Nome:</span>
              <span className="text-sm">{user?.full_name || "Não informado"}</span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              <span className="text-sm font-medium text-muted-foreground">E-mail:</span>
              <span className="text-sm">{user?.email}</span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              <span className="text-sm font-medium text-muted-foreground">Cargo:</span>
              <span className="text-sm capitalize">{user?.job_title || "Solicitante"}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Palette className="h-5 w-5 text-primary" />
              <CardTitle>Aparência</CardTitle>
            </div>
            <CardDescription>
              Personalize como o sistema aparece para você.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground italic">
              Opções de tema e layout em breve.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-primary" />
              <CardTitle>Notificações</CardTitle>
            </div>
            <CardDescription>
              Configure como você deseja ser alertado.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground italic">
              Configurações de e-mail e alertas em breve.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              <CardTitle>Segurança</CardTitle>
            </div>
            <CardDescription>
              Proteja sua conta e altere sua senha.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground italic">
              Alteração de senha e MFA em breve.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}