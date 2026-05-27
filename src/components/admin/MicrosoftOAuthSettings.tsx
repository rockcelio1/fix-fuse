import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Circle, AlertTriangle, ExternalLink, Info, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export function MicrosoftOAuthSettings() {
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<any>(null);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      const { data, error } = await supabase
        .from("auth_provider_settings")
        .select("*")
        .eq("provider", "azure")
        .maybeSingle();

      if (error) throw error;
      setSettings(data);
    } catch (error: any) {
      console.error("Error fetching settings:", error);
    } finally {
      setLoading(false);
    }
  };

  const samlStatusMessage = "SAML desativado devido a restrição de domínio verificado no Microsoft Entra ID.";

  return (
    <div className="space-y-6">
      <Card className="border-blue-100 bg-blue-50/30">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <CardTitle className="text-xl flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-blue-600" />
                Microsoft OAuth (Azure)
              </CardTitle>
              <CardDescription>
                Login corporativo Microsoft configurado via OAuth seguro do Supabase.
              </CardDescription>
            </div>
            {settings?.active ? (
              <Badge className="bg-green-100 text-green-700 border-green-200">
                <CheckCircle2 className="h-3 w-3 mr-1" />
                Ativo
              </Badge>
            ) : (
              <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">
                <Circle className="h-3 w-3 mr-1" />
                Inativo
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-muted-foreground">Domínio permitido</p>
              <p className="text-lg font-semibold">facom.com.br</p>
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-muted-foreground">Provider</p>
              <p className="text-lg font-semibold">Azure / Microsoft 365</p>
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t">
            <h3 className="font-semibold flex items-center gap-2">
              <Info className="h-4 w-4" />
              Checklist de Configuração
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                { label: "Provider Azure habilitado no Supabase Auth", checked: true },
                { label: "Client ID configurado", checked: true },
                { label: "Client Secret configurado", checked: true },
                { label: "Callback URL configurada", checked: true },
                { label: "Domínio facom.com.br validado no sistema", checked: true },
                { label: "Teste de login realizado", checked: settings?.last_test_status === 'success' },
              ].map((item, idx) => (
                <div key={idx} className="flex items-center gap-2 text-sm">
                  {item.checked ? (
                    <CheckCircle2 className="h-4 w-4 text-green-500" />
                  ) : (
                    <Circle className="h-4 w-4 text-muted" />
                  )}
                  <span className={item.checked ? "text-foreground" : "text-muted-foreground"}>
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-100 rounded-lg p-4 space-y-3">
            <div className="flex items-center gap-2 text-amber-800 font-semibold">
              <AlertTriangle className="h-4 w-4" />
              Migração do fluxo SAML
            </div>
            <p className="text-sm text-amber-700">
              O fluxo SAML anterior foi desativado automaticamente. {samlStatusMessage}
            </p>
          </div>

          <div className="space-y-4 pt-4 border-t">
            <h3 className="font-semibold">Instruções de Configuração</h3>
            
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-3">
                <h4 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">No Supabase Dashboard</h4>
                <ol className="text-sm space-y-2 list-decimal list-inside">
                  <li>Acesse o <strong>Dashboard do Supabase</strong>.</li>
                  <li>Vá em <strong>Authentication</strong> → <strong>Providers</strong>.</li>
                  <li>Localize <strong>Azure</strong> e ative o interruptor.</li>
                  <li>Informe o <strong>Client ID</strong> e o <strong>Client Secret</strong>.</li>
                  <li>Copie o <strong>Callback URL</strong> exibido no Supabase.</li>
                  <li>Clique em <strong>Save</strong>.</li>
                </ol>
              </div>

              <div className="space-y-3">
                <h4 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">No Microsoft Entra ID</h4>
                <ol className="text-sm space-y-2 list-decimal list-inside">
                  <li>Acesse <strong>App registrations</strong> e abra o app.</li>
                  <li>Vá em <strong>Authentication</strong>.</li>
                  <li>Adicione um <strong>Web Redirect URI</strong>.</li>
                  <li>Cole o <strong>Callback URL</strong> do Supabase.</li>
                  <li>Vá em <strong>Certificates & secrets</strong>.</li>
                  <li>Crie um novo <strong>Client Secret</strong>.</li>
                  <li>Copie o <strong>Value</strong> para o Supabase.</li>
                </ol>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-3">
        <Button variant="outline" onClick={() => window.open('https://supabase.com/dashboard', '_blank')}>
          Abrir Supabase Dashboard
          <ExternalLink className="ml-2 h-4 w-4" />
        </Button>
        <Button onClick={() => window.location.href = '/login'}>
          Testar Login agora
        </Button>
      </div>
    </div>
  );
}
