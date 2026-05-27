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
      <Card className="border-amber-100 bg-amber-50/30">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <CardTitle className="text-xl flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-amber-600" />
                Microsoft OAuth (Fase 2)
              </CardTitle>
              <CardDescription>
                O login corporativo Microsoft está planejado para a próxima etapa do projeto.
              </CardDescription>
            </div>
            <Badge variant="outline" className="bg-amber-100 text-amber-700 border-amber-200">
              <Circle className="h-3 w-3 mr-1" />
              Pendente (Fase 2)
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="bg-white border border-amber-100 rounded-lg p-6 space-y-4">
            <div className="flex items-center gap-3 text-amber-800 font-bold text-lg">
              <AlertTriangle className="h-6 w-6" />
              Cronograma de Entrega Seguro
            </div>
            
            <div className="space-y-4">
              <p className="text-sm text-amber-700 leading-relaxed">
                Para garantir a entrega imediata do sistema à gerência, o login Microsoft foi movido para a <strong>Fase 2</strong>. 
                Nesta primeira fase, utilizaremos o sistema de login interno seguro (e-mail e senha).
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="p-4 border border-blue-100 bg-blue-50/50 rounded-lg">
                  <h4 className="font-bold text-blue-900 mb-2 flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-blue-600" /> Fase 1: Atual
                  </h4>
                  <ul className="text-sm space-y-1 text-blue-800">
                    <li>• Login por e-mail e senha</li>
                    <li>• Recuperação de senha</li>
                    <li>• Perfis e níveis de acesso</li>
                    <li>• Cadastro manual de usuários</li>
                  </ul>
                </div>

                <div className="p-4 border border-slate-200 bg-slate-50 rounded-lg">
                  <h4 className="font-bold text-slate-700 mb-2 flex items-center gap-2">
                    <Circle className="h-4 w-4 text-slate-400" /> Fase 2: Futuro
                  </h4>
                  <ul className="text-sm space-y-1 text-slate-600">
                    <li>• Integração Microsoft OAuth</li>
                    <li>• Domínio personalizado</li>
                    <li>• Sincronização automática</li>
                    <li>• MFA via Microsoft</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t">
            <h3 className="font-semibold flex items-center gap-2 text-muted-foreground">
              <Info className="h-4 w-4" />
              Requisitos para Fase 2
            </h3>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm text-muted-foreground">
              <li className="flex items-center gap-2">• Domínio facom.com.br validado no Supabase</li>
              <li className="flex items-center gap-2">• Acesso Global Admin ao Microsoft Entra ID</li>
              <li className="flex items-center gap-2">• SSL e HTTPS em domínio de produção</li>
              <li className="flex items-center gap-2">• Revisão das políticas de Auth do Supabase</li>
            </ul>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-3">
        <Button variant="outline" onClick={() => window.location.href = '/'}>
          Voltar ao Dashboard
        </Button>
      </div>
    </div>
  );
}
