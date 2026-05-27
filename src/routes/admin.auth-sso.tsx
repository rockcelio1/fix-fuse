import { createFileRoute } from "@tanstack/react-router";
import { SAMLSSOWizard } from "@/components/admin/SAMLSSOWizard";

export const Route = createFileRoute("/admin/auth-sso")({
  component: SAMLSSOWizardPage,
});

function SAMLSSOWizardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Configurações de Autenticação</h1>
        <p className="text-muted-foreground">
          Gerencie os métodos de entrada e integração com provedores de identidade.
        </p>
      </div>
      <SAMLSSOWizard />
    </div>
  );
}
