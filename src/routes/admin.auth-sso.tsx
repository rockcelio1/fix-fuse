import { createFileRoute } from "@tanstack/react-router";
import { MicrosoftOAuthSettings } from "@/components/admin/MicrosoftOAuthSettings";

export const Route = createFileRoute("/admin/auth-sso")({
  component: MicrosoftOAuthSettingsPage,
});

function MicrosoftOAuthSettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Configurações de Autenticação</h1>
        <p className="text-muted-foreground">
          Gerencie o acesso corporativo via Microsoft OAuth.
        </p>
      </div>
      <MicrosoftOAuthSettings />
    </div>
  );
}
