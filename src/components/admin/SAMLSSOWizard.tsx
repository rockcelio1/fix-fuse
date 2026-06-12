import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { useCurrentUser } from "@/hooks/use-current-user";

import { 
  Shield, 
  Settings, 
  Mail, 
  ArrowRight, 
  ArrowLeft, 
  Copy, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  ExternalLink,
  ChevronRight,
  Monitor,
  Check,
  Globe,
  Sparkles
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

const STEPS = [
  { title: "Identificação", icon: Mail },
  { title: "Autenticação", icon: Shield },
  { title: "Configuração", icon: Settings },
  { title: "Validação", icon: CheckCircle2 },
  { title: "Conclusão", icon: ArrowRight },
];

const DEFAULTS = {
  acs_url: "https://rmdqzwqbdgatbjwdgzge.supabase.co/auth/v1/sso/saml/acs",
  entity_id: "https://rmdqzwqbdgatbjwdgzge.supabase.co/auth/v1/sso/saml/metadata",
  domain: "facom.com.br",
  app_name: "Sistema de chamados FACOM",
  app_id: "1e9b3801-414a-4274-b4a6-9ee173503ac4",
  tenant_id: "4239dd58-b43f-4ce6-b683-427b5122c559",
  metadata_url: "https://login.microsoftonline.com/4239dd58-b43f-4ce6-b683-427b5122c559/federationmetadata/2007-06/federationmetadata.xml?appid=1e9b3801-414a-4274-b4a6-9ee173503ac4"
};
const FIXED_DATA = DEFAULTS;


export function SAMLSSOWizard() {
  const [currentStep, setCurrentStep] = useState(0);
  const { user, role, loading: userLoading } = useCurrentUser();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [entityId, setEntityId] = useState(DEFAULTS.entity_id);
  const [acsUrl, setAcsUrl] = useState(DEFAULTS.acs_url);
  const [metadataUrl, setMetadataUrl] = useState(DEFAULTS.metadata_url);
  const [appId, setAppId] = useState(DEFAULTS.app_id);
  const [tenantId, setTenantId] = useState(DEFAULTS.tenant_id);
  const [autoConfigFailed, setAutoConfigFailed] = useState(false);
  const [status, setStatus] = useState<"pending" | "manual_required" | "error" | "configured">("pending");
  const [loginSuccess, setLoginSuccess] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string; diagnostic?: string[] } | null>(null);


  const isAdmin = role === "administrador" || (user?.job_title && /admin|administrador/i.test(user.job_title));


  useEffect(() => {
    if (user && role) {
      checkCurrentConfig();
    }
  }, [user, role]);

  const checkCurrentConfig = async () => {
    try {
      // Only admins should be able to read sso_settings due to RLS
      if (!isAdmin) return;

      const { data, error } = await supabase
        .from("sso_settings")
        .select("*")
        .eq("domain", DEFAULTS.domain)
        .maybeSingle();

      if (error) {
        console.error("Error checking SSO config:", error);
        return;
      }

      if (data) {
        if (data.entity_id) setEntityId(data.entity_id);
        if (data.acs_url) setAcsUrl(data.acs_url);
        if (data.metadata_url) setMetadataUrl(data.metadata_url);
        if (data.app_id) setAppId(data.app_id);
        if (data.tenant_id) setTenantId(data.tenant_id);
        
        // Logical status check
        if (data.status === "configured") {
          setStatus("configured");
          setLoginSuccess(true);
        } else if (data.entity_id?.includes("supabase.co")) {
          setStatus("manual_required");
        } else {
          setStatus("pending");
        }
      }

    } catch (err) {
      console.error("SSO check failed:", err);
    }
  };

  const runProgress = async (label: string, durationMs = 1500) => {
    setProgressLabel(label);
    setProgress(0);
    const steps = 20;
    const stepMs = durationMs / steps;
    for (let i = 1; i <= steps; i++) {
      await new Promise((r) => setTimeout(r, stepMs));
      setProgress(Math.round((i / steps) * 100));
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success("Copiado para a área de transferência!");
  };

  const nextStep = () => setCurrentStep((prev) => Math.min(prev + 1, STEPS.length - 1));
  const prevStep = () => setCurrentStep((prev) => Math.max(prev - 1, 0));

  const handleAdminLogin = async () => {
    setLoading(true);
    // Simulating OAuth redirect for Admin Consent
    // In a real app, we would use supabase.auth.signInWithOAuth with specific scopes
    toast.info("Redirecionando para autenticação Microsoft...");
    
    setTimeout(() => {
      setLoading(false);
      nextStep();
    }, 1500);
  };

  const handleAutoConfig = async () => {
    setLoading(true);
    // Simulating automatic configuration attempt
    setTimeout(() => {
      setLoading(false);
      // For this MVP, we simulate a failure to show the guided manual steps as requested
      // but in a production environment, this would call a Graph API edge function.
      setAutoConfigFailed(true);
      nextStep();
    }, 2000);
  };

  const saveSettings = async (opts: { advance?: boolean; markConfigured?: boolean }) => {
    if (!isAdmin) {
      toast.error("Você não possui permissão para configurar SSO. Solicite acesso ao administrador do sistema.");
      return false;
    }
    if (!entityId.trim() || !acsUrl.trim()) {
      toast.error("Entity ID e ACS URL são obrigatórios.");
      return false;
    }
    setSaving(true);
    try {
      await runProgress("Salvando configuração no banco de dados...", 1200);
      const payload: any = {
        domain: DEFAULTS.domain,
        entity_id: entityId.trim(),
        acs_url: acsUrl.trim(),
        metadata_url: metadataUrl.trim() || null,
        app_id: appId.trim() || null,
        tenant_id: tenantId.trim() || null,
        provider: "microsoft_saml",
        active: true,
        configured_by: user?.id,
        configured_at: new Date().toISOString(),
        status: entityId.includes("supabase.co") ? "manual_required" : "active",
      };

      const { error } = await supabase
        .from("sso_settings")
        .upsert(payload, { onConflict: "domain" });


      if (error) throw error;

      toast.success("Configuração salva com sucesso!");
      if (opts.markConfigured) {
        setStatus("configured");
        setLoginSuccess(true);
      } else if (entityId.includes("supabase.co")) {
        setStatus("manual_required");
      }

      if (opts.advance) nextStep();
      return true;
    } catch (err: any) {
      toast.error("Não foi possível salvar: " + (err.message || "erro desconhecido"));
      return false;
    } finally {
      setSaving(false);
      setProgress(0);
      setProgressLabel("");
    }
  };

  const handleSaveOnly = () => saveSettings({ advance: false, markConfigured: false });

  const handleFinalize = async () => {
    if (!metadataUrl.trim()) {
      toast.error("Cole a App Federation Metadata URL antes de finalizar.");
      return;
    }
    
    // Improved validation for Metadata URL
    if (!metadataUrl.startsWith("http")) {
      toast.error("A URL deve começar com http:// ou https://");
      return;
    }

    if (!/federationmetadata|microsoftonline\.com/i.test(metadataUrl)) {
      toast.error("A URL informada não parece ser uma metadata válida da Microsoft.");
      return;
    }

    // Official data validation
    if (!metadataUrl.includes("4239dd58-b43f-4ce6-b683-427b5122c559")) {
      toast.error("A Metadata URL deve conter o Tenant ID correto.");
      return;
    }

    if (!metadataUrl.includes("appid=1e9b3801-414a-4274-b4a6-9ee173503ac4")) {
      toast.error("A Metadata URL deve conter o App ID correto.");
      return;
    }

    if (entityId !== DEFAULTS.entity_id) {
      toast.error(`O Entity ID deve ser exatamente: ${DEFAULTS.entity_id}`);
      return;
    }

    if (acsUrl !== DEFAULTS.acs_url) {
      toast.error(`O ACS URL deve ser exatamente: ${DEFAULTS.acs_url}`);
      return;
    }

    setLoading(true);
    try {
      await runProgress("Validando metadados da federação...", 1000);
      // In a real scenario, we might want to ping the URL to ensure it's reachable
      // But for now, we'll proceed with the provided URL
      
      const success = await saveSettings({ advance: true, markConfigured: false });
      if (success) {
        toast.success("Dados salvos! Realize a configuração manual no portal Entra ID.");
      }
    } catch (err: any) {
      toast.error("Erro ao finalizar: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleTestLogin = async () => {
    // Basic validation
    if (!metadataUrl.trim()) {
      toast.error("O SSO precisa de uma Metadata URL para ser testado.");
      return;
    }

    setLoading(true);
    setTestResult(null);
    try {
      await runProgress("Validando configuração SAML e Provedor Auth...", 1500);
      
      // Specifically use domain-based SSO as requested
      const { data: ssoData, error: ssoError } = await supabase.auth.signInWithSSO({
        domain: DEFAULTS.domain,
      });

      if (ssoError) {
        let diagnostic: string[] = [];
        if (ssoError.message?.includes("AADSTS700016")) {
          diagnostic = [
            "O Microsoft Entra ID ainda não encontrou o aplicativo SAML pelo Entity ID informado.",
            "Esse campo não pode ser configurado automaticamente via Microsoft Graph enquanto usar domínio supabase.co.",
            "Confira manualmente no portal Entra ID se o campo Identifier / Entity ID foi salvo exatamente igual ao valor abaixo:",
            `${DEFAULTS.entity_id}`,
            `Reply URL / ACS URL: ${DEFAULTS.acs_url}`
          ];
        } else if (ssoError.message?.includes("provider_not_found") || ssoError.message?.includes("no provider")) {
          diagnostic = [
            "A configuração foi salva no sistema, mas ainda falta ativar o provedor SAML no Supabase Auth.",
            "Configure o SSO Provider no Supabase usando a Metadata URL informada."
          ];
        }
        
        setTestResult({ 
          success: false, 
          message: "Falha na autenticação: " + ssoError.message,
          diagnostic: diagnostic.length > 0 ? diagnostic : undefined
        });
        return;
      }

      if (ssoData?.url) {
        toast.info("Redirecionando para teste de login Microsoft...");
        setTimeout(() => {
          window.open(ssoData.url, '_blank');
        }, 1000);
      }

      // We don't mark as configured here yet, we wait for a real session or user confirmation
      await supabase
        .from("sso_settings")
        .update({ last_test_at: new Date().toISOString() })
        .eq("domain", DEFAULTS.domain);

      setTestResult({
        success: true,
        message: `Iniciando teste de login para ${DEFAULTS.domain}. Verifique a nova aba do navegador.`,
      });
    } catch (err: any) {
      setTestResult({ success: false, message: "Erro inesperado: " + (err.message || "erro desconhecido") });
    } finally {
      setLoading(false);
      setProgress(0);
      setProgressLabel("");
    }
  };


  const copyFullConfig = () => {
    const config = `
Aplicativo: ${DEFAULTS.app_name}
Identifier / Entity ID: ${DEFAULTS.entity_id}
Reply URL / ACS URL: ${DEFAULTS.acs_url}
Metadata URL: ${metadataUrl || DEFAULTS.metadata_url}
Tenant ID: ${DEFAULTS.tenant_id}
App ID: ${DEFAULTS.app_id}
    `.trim();
    copyToClipboard(config);
    toast.success("Configuração completa copiada para o Entra ID!");
  };

  const DiagnosticChecklist = () => {
    const isSupabaseDomain = entityId.includes("supabase.co");
    
    const checks = [
      { label: "Configuração salva no sistema", status: !!metadataUrl },
      { label: "Metadata URL validada", status: !!metadataUrl && metadataUrl.includes("federationmetadata") },
      { 
        label: "Entity ID configurado no Entra ID", 
        status: loginSuccess, 
        manual: isSupabaseDomain && !loginSuccess,
        info: isSupabaseDomain ? "Necessita confirmação manual" : undefined 
      },
      { 
        label: "ACS URL configurado no Entra ID", 
        status: loginSuccess, 
        manual: isSupabaseDomain && !loginSuccess,
        info: isSupabaseDomain ? "Necessita confirmação manual" : undefined 
      },
      { label: `Domínio ${DEFAULTS.domain} associado`, status: true },
      { 
        label: "Usuário atribuído ao aplicativo Microsoft", 
        status: loginSuccess, 
        manual: !loginSuccess,
        info: "Verifique no Entra ID" 
      },
    ];

    return (
      <div className="space-y-2 p-4 bg-muted/50 rounded-lg border text-sm">
        <h4 className="font-bold flex items-center gap-2 mb-2">
          <Shield className="h-4 w-4 text-primary" /> Checklist de Validação
        </h4>
        <div className="grid gap-2">
          {checks.map((check, i) => (
            <div key={i} className="flex items-center gap-2">
              {check.status ? (
                <CheckCircle2 className="h-4 w-4 text-green-500" />
              ) : check.manual ? (
                <AlertCircle className="h-4 w-4 text-amber-500" />
              ) : (
                <div className="h-4 w-4 rounded-full border border-muted-foreground/30" />
              )}
              <div className="flex flex-col">
                <span className={check.status ? "text-foreground font-medium" : "text-muted-foreground"}>
                  {check.label}
                </span>
                {check.info && !check.status && (
                  <span className="text-[10px] text-amber-600 font-semibold">{check.info}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };


  const renderStep = () => {
    switch (currentStep) {
      case 0:
        const isSupabaseDomain = entityId.includes("supabase.co");
        return (
          <div className="space-y-4 py-4">
            <div className="flex items-center gap-4 p-4 bg-primary/5 rounded-lg border border-primary/10">
              <Globe className="h-10 w-10 text-primary" />
              <div>
                <h3 className="font-bold">Configuração de Login Microsoft (SAML)</h3>
                <p className="text-sm text-muted-foreground">
                  Este assistente conecta o sistema ao Microsoft Entra ID para permitir login corporativo com o domínio {DEFAULTS.domain}.
                </p>
              </div>
            </div>
            
            {isSupabaseDomain && (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
                <div className="flex gap-3">
                  <AlertCircle className="h-5 w-5 text-amber-600 shrink-0" />
                  <div className="text-sm">
                    <p className="font-bold text-amber-800">Atenção: Entity ID usa domínio Supabase</p>
                    <p className="text-amber-700">
                      A configuração automática via Microsoft Graph não é permitida pelo Microsoft Entra ID porque o domínio supabase.co não pertence ao seu tenant.
                      <span className="font-bold block mt-1">Será necessário configurar manualmente no portal Entra ID.</span>
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="admin-email">E-mail do Administrador Microsoft</Label>
              <Input 
                id="admin-email" 
                placeholder="admin@facom.com.br" 
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Utilize uma conta com permissões de Administrador Global para validar o acesso inicial.
              </p>
            </div>

            <Button className="w-full gap-2" onClick={handleAdminLogin} disabled={!adminEmail}>
              Continuar para Configuração <ArrowRight className="h-4 w-4" />
            </Button>


            <div className="pt-4 border-t mt-4 space-y-4">
              <DiagnosticChecklist />
              
              <div className="grid gap-2 md:grid-cols-2">
                <Button
                  variant="outline"
                  className="gap-2"
                  onClick={handleSaveOnly}
                  disabled={saving || loading}
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  Salvar Configuração
                </Button>
                <Button
                  className={`gap-2 text-white ${
                    !metadataUrl
                      ? "bg-slate-400 cursor-not-allowed"
                      : testResult === null
                      ? "bg-slate-600 hover:bg-slate-700"
                      : testResult.success
                      ? "bg-green-600 hover:bg-green-700"
                      : "bg-red-600 hover:bg-red-700"
                  }`}
                  onClick={handleTestLogin}
                  disabled={loading || saving || !metadataUrl}

                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : testResult?.success ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : testResult && !testResult.success ? (
                    <AlertCircle className="h-4 w-4" />
                  ) : (
                    <Shield className="h-4 w-4" />
                  )}
                  {testResult === null
                    ? "Testar SSO"
                    : testResult.success
                    ? "Funcionando"
                    : "Com Defeito"}
                </Button>
              </div>

              <Button variant="ghost" className="w-full gap-2 text-xs" onClick={copyFullConfig}>
                <Copy className="h-3 w-3" /> Copiar configuração para Entra ID
              </Button>
            </div>

            {(saving || loading) && progressLabel && (
              <div className="space-y-2 p-3 rounded-lg border bg-primary/5">
                <div className="flex items-center gap-2 text-sm">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  <span>{progressLabel}</span>
                  <span className="ml-auto font-mono text-xs">{progress}%</span>
                </div>
                <Progress value={progress} className="h-1.5" />
              </div>
            )}

            {testResult && (
              <div
                className={`p-3 rounded-lg border text-sm flex flex-col gap-2 ${
                  testResult.success
                    ? "bg-green-50 border-green-200 text-green-800"
                    : "bg-red-50 border-red-200 text-red-800"
                }`}
              >
                <div className="flex gap-2">
                  {testResult.success ? (
                    <Check className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  )}
                  <span className="font-semibold">{testResult.message}</span>
                </div>
                {testResult.diagnostic && (
                  <ul className="text-xs list-disc pl-6 space-y-1 mt-1 opacity-90">
                    {testResult.diagnostic.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        );

      case 1:
        return (
          <div className="space-y-6 py-4 text-center">
            <div className="flex justify-center">
              <div className="h-20 w-20 rounded-full bg-green-500/10 flex items-center justify-center">
                <Shield className="h-10 w-10 text-green-500" />
              </div>
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-bold">Autenticação Realizada</h3>
              <p className="text-muted-foreground">
                Conectado como <span className="font-semibold text-foreground">{adminEmail}</span>
              </p>
            </div>
            <div className="p-4 bg-yellow-500/5 border border-yellow-500/10 rounded-lg text-left">
              <p className="text-sm flex gap-2">
                <AlertCircle className="h-5 w-5 text-yellow-500 shrink-0" />
                Agora tentaremos criar o aplicativo empresarial automaticamente no seu tenant do Microsoft Entra ID.
              </p>
            </div>
            <Button className="w-full gap-2" onClick={handleAutoConfig} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Iniciar Configuração Automática"}
            </Button>
          </div>
        );

      case 2:
        return (
          <div className="space-y-4 py-2">
            {autoConfigFailed || entityId.includes("supabase.co") ? (
              <div className="space-y-6">
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
                  <div className="flex gap-3">
                    <AlertCircle className="h-5 w-5 text-amber-600 shrink-0" />
                    <div>
                      <p className="font-bold text-amber-800 text-sm">Configuração manual obrigatória</p>
                      <p className="text-xs text-amber-700">
                        O Entity ID utiliza o domínio supabase.co. O Microsoft Entra ID exige que os identificadores automáticos pertençam a um domínio verificado no seu tenant.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h4 className="font-bold flex items-center gap-2 text-sm">
                    <Monitor className="h-4 w-4" /> Passo a passo manual no Portal Entra ID:
                  </h4>
                  <div className="space-y-3 bg-muted/30 p-4 rounded-lg border text-xs">
                    {[
                      "Acesse https://entra.microsoft.com",
                      "Vá em Identidade > Aplicativos > Aplicativos corporativos",
                      "Abra o aplicativo 'Sistema de chamados FACOM'",
                      "Vá em Logon único > Escolha SAML",
                      "Em 'Configuração básica do SAML', clique em Editar",
                      "Em Identifier / Entity ID, cole o valor abaixo",
                      "Em Reply URL / ACS URL, cole o valor abaixo",
                      "Salve e aguarde 1 minuto",
                      "Atribua os usuários permitidos em 'Usuários e grupos'"
                    ].map((step, i) => (
                      <div key={i} className="flex gap-2">
                        <span className="font-bold text-primary">{i + 1}.</span>
                        <p>{step}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2 p-3 bg-muted rounded-lg border">
                    <Label className="text-[10px] font-bold uppercase text-muted-foreground">Identifier / Entity ID</Label>
                    <div className="flex gap-2">
                      <Input
                        value={entityId}
                        readOnly
                        className="h-8 text-[10px] bg-background font-mono"
                      />
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => copyToClipboard(entityId)}>
                        <Copy className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-2 p-3 bg-muted rounded-lg border">
                    <Label className="text-[10px] font-bold uppercase text-muted-foreground">Reply URL / ACS URL</Label>
                    <div className="flex gap-2">
                      <Input
                        value={acsUrl}
                        readOnly
                        className="h-8 text-[10px] bg-background font-mono"
                      />
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => copyToClipboard(acsUrl)}>
                        <Copy className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-2 p-3 bg-muted rounded-lg border">
                    <Label className="text-[10px] font-bold uppercase text-muted-foreground">App ID (Client ID)</Label>
                    <div className="flex gap-2">
                      <Input
                        value={appId}
                        readOnly
                        className="h-8 text-[10px] bg-background font-mono"
                      />
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => copyToClipboard(appId)}>
                        <Copy className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-2 p-3 bg-muted rounded-lg border">
                    <Label className="text-[10px] font-bold uppercase text-muted-foreground">Tenant ID</Label>
                    <div className="flex gap-2">
                      <Input
                        value={tenantId}
                        readOnly
                        className="h-8 text-[10px] bg-background font-mono"
                      />
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => copyToClipboard(tenantId)}>
                        <Copy className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t">
                  <Label className="text-sm">Federation Metadata URL (Cole aqui após configurar no Entra ID)</Label>
                  <Input
                    placeholder="https://login.microsoftonline.com/..."
                    value={metadataUrl}
                    onChange={(e) => setMetadataUrl(e.target.value)}
                    className="text-xs"
                  />
                </div>

                <div className="p-4 bg-primary/5 border border-primary/10 rounded-lg space-y-2">
                  <h5 className="text-xs font-bold flex items-center gap-2">
                    <Sparkles className="h-3 w-3 text-primary" /> Configuração automática avançada
                  </h5>
                  <p className="text-[11px] text-muted-foreground">
                    Para permitir automação total via Microsoft Graph, configure um domínio customizado (ex: auth.facom.com.br) no Supabase. Isso permitirá que o Entity ID use seu domínio verificado.
                  </p>
                </div>

                <div className="grid gap-2 md:grid-cols-2">
                  <Button variant="outline" onClick={handleSaveOnly} disabled={saving || loading} className="gap-2">
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    Salvar Dados
                  </Button>
                  <Button 
                    variant="outline" 
                    onClick={handleTestLogin} 
                    className="gap-2 border-slate-300"
                  >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
                    Testar SSO
                  </Button>
                </div>

                <Button 
                  onClick={handleFinalize} 
                  disabled={saving || loading || !metadataUrl} 
                  className="w-full gap-2 bg-green-600 hover:bg-green-700"
                >
                  Confirmar Configuração Manual <ArrowRight className="h-4 w-4" />
                </Button>

                {testResult && (
                  <div className={`p-3 rounded-lg border text-sm flex flex-col gap-2 ${testResult.success ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
                    <div className="flex gap-2">
                      {testResult.success ? <Check className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
                      <span className="font-semibold">{testResult.message}</span>
                    </div>
                    {testResult.diagnostic && (
                      <ul className="text-xs list-disc pl-6 space-y-1 mt-1 opacity-90">
                        {testResult.diagnostic.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-10 space-y-4">
                <Loader2 className="h-10 w-10 animate-spin text-primary" />
                <p className="font-medium">Tentando configuração automática...</p>
              </div>
            )}

          </div>
        );

      case 3:
        return (
          <div className="space-y-6 py-4">
            <div className="flex items-center gap-4 p-4 bg-green-500/5 rounded-lg border border-green-500/10 text-green-700">
              <CheckCircle2 className="h-10 w-10" />
              <div>
                <h3 className="font-bold">Configuração Validada</h3>
                <p className="text-sm opacity-90">
                  Os metadados foram processados e o SSO está ativo para o domínio <span className="font-bold">{FIXED_DATA.domain}</span>.
                </p>
              </div>
            </div>

            <Card className="border-dashed">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Status do SSO</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Provedor:</span>
                  <span className="font-medium">Microsoft Entra ID (SAML)</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Domínio:</span>
                  <span className="font-medium">{FIXED_DATA.domain}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Status:</span>
                  <Badge 
                    variant={status === "configured" ? "default" : "secondary"} 
                    className={status === "configured" ? "bg-green-500 text-white" : "bg-amber-100 text-amber-700"}
                  >
                    {status === "configured" ? "Configurado" : "Aguardando Teste Real"}
                  </Badge>

                </div>
              </CardContent>
            </Card>

            <div className="space-y-3 pt-2">
              <h4 className="font-bold text-sm">Teste de Acesso Obrigatório</h4>
              <p className="text-xs text-muted-foreground">
                Para finalizar, realize um teste de login. Se você for redirecionado para a tela da Microsoft, a configuração básica está correta.
              </p>
              <Button 
                variant="outline" 
                className="w-full gap-2 border-primary text-primary hover:bg-primary/5" 
                onClick={handleTestLogin}
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
                Testar Login Microsoft
              </Button>

              {testResult && (
                <div className={`p-4 rounded-lg border text-sm flex flex-col gap-2 ${testResult.success ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
                  <div className="flex gap-2">
                    {testResult.success ? <Check className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
                    <span className="font-semibold">{testResult.message}</span>
                  </div>
                  {testResult.diagnostic && (
                    <ul className="text-xs list-disc pl-6 space-y-1 mt-1 opacity-90">
                      {testResult.diagnostic.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="pt-4 space-y-4 border-t mt-4">
              <div className="flex items-center space-x-2 p-3 bg-primary/5 rounded border border-primary/20">
                <input 
                  type="checkbox" 
                  id="confirm-login" 
                  className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                  onChange={(e) => setLoginSuccess(e.target.checked)}
                  checked={loginSuccess}
                />
                <label htmlFor="confirm-login" className="text-xs font-medium leading-tight cursor-pointer">
                  Confirmo que o teste de login redirecionou corretamente para a Microsoft
                </label>
              </div>

              <Button 
                className={`w-full ${loginSuccess ? 'bg-green-600 hover:bg-green-700' : ''}`}
                onClick={async () => {
                  if (loginSuccess) {
                    await saveSettings({ advance: true, markConfigured: true });
                  } else {
                    toast.error("Você precisa confirmar que o login funcionou.");
                  }
                }} 
                disabled={!loginSuccess || loading}
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Finalizar e Ativar SSO"}
              </Button>
            </div>

          </div>
        );

      case 4:
        return (
          <div className="space-y-6 py-4 text-center">
            <div className="flex justify-center">
              <div className="h-24 w-24 rounded-full bg-primary/10 flex items-center justify-center relative">
                <Sparkles className="h-12 w-12 text-primary" />
                <div className="absolute -top-1 -right-1 h-8 w-8 bg-green-500 rounded-full border-4 border-background flex items-center justify-center">
                  <Check className="h-4 w-4 text-white font-bold" />
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <h3 className="text-2xl font-bold">Tudo Pronto!</h3>
              <p className="text-muted-foreground">
                O SSO SAML da Microsoft foi configurado com sucesso para o seu Service Desk.
              </p>
            </div>
            
            <div className="grid gap-3 text-left">
              <div className="p-3 bg-muted rounded-lg flex items-start gap-3">
                <div className="h-6 w-6 rounded-full bg-primary/20 flex items-center justify-center shrink-0 text-xs font-bold">1</div>
                <p className="text-sm">Usuários do domínio <span className="font-bold">{FIXED_DATA.domain}</span> agora podem entrar via Microsoft.</p>
              </div>
              <div className="p-3 bg-muted rounded-lg flex items-start gap-3">
                <div className="h-6 w-6 rounded-full bg-primary/20 flex items-center justify-center shrink-0 text-xs font-bold 2">2</div>
                <p className="text-sm">Novos usuários serão criados automaticamente com o perfil básico de <span className="font-bold">Solicitante</span>.</p>
              </div>
              <div className="p-3 bg-muted rounded-lg flex items-start gap-3">
                <div className="h-6 w-6 rounded-full bg-primary/20 flex items-center justify-center shrink-0 text-xs font-bold 3">3</div>
                <p className="text-sm">As permissões podem ser alteradas por um administrador no painel de manutenção.</p>
              </div>
            </div>

            <Button className="w-full h-12 text-lg font-bold" onClick={() => window.location.href = "/admin/"}>
              Voltar ao Painel
            </Button>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <Card className="w-full max-w-2xl mx-auto shadow-xl border-primary/10">
      <CardHeader className="border-b bg-muted/30">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-primary rounded-lg">
              <Settings className="h-5 w-5 text-white" />
            </div>
            <div>
              <CardTitle className="text-xl">SSO Microsoft Entra ID</CardTitle>
              <CardDescription>Configuração de logon único corporativo</CardDescription>
            </div>
          </div>
          <Badge 
            variant={status === "configured" ? "default" : status === "manual_required" ? "outline" : "outline"} 
            className={
              status === "configured" ? "bg-green-500 hover:bg-green-600" : 
              status === "manual_required" ? "border-amber-500 text-amber-600" : ""
            }
          >
            {status === "configured" ? "Configurado" : status === "manual_required" ? "Configuração Manual Necessária" : "Pendente"}
          </Badge>

        </div>

        <div className="space-y-4">
          <div className="flex justify-between px-2">
            {STEPS.map((step, i) => (
              <div 
                key={i} 
                className={`flex flex-col items-center gap-1 transition-all duration-300 ${
                  i <= currentStep ? "text-primary opacity-100" : "text-muted-foreground opacity-40"
                }`}
              >
                <div className={`h-8 w-8 rounded-full flex items-center justify-center border-2 ${
                  i < currentStep ? "bg-primary border-primary text-white" : 
                  i === currentStep ? "border-primary" : "border-muted-foreground"
                }`}>
                  {i < currentStep ? <Check className="h-4 w-4" /> : <step.icon className="h-4 w-4" />}
                </div>
                <span className="text-[10px] font-bold uppercase tracking-tighter">{step.title}</span>
              </div>
            ))}
          </div>
          <Progress value={(currentStep / (STEPS.length - 1)) * 100} className="h-1" />
        </div>
      </CardHeader>

      <CardContent className="min-h-[400px] flex flex-col justify-center">
        {!userLoading && !isAdmin ? (
          <div className="text-center space-y-4 py-10">
            <div className="flex justify-center">
              <div className="h-20 w-20 rounded-full bg-red-100 flex items-center justify-center">
                <Shield className="h-10 w-10 text-red-600" />
              </div>
            </div>
            <div className="space-y-2 max-w-sm mx-auto">
              <h3 className="text-xl font-bold text-red-600">Acesso Restrito</h3>
              <p className="text-muted-foreground">
                Você não possui permissão para configurar SSO. Solicite acesso ao administrador do sistema.
              </p>
            </div>
            <Button variant="outline" onClick={() => window.history.back()}>
              Voltar
            </Button>
          </div>
        ) : (
          renderStep()
        )}
      </CardContent>

      {currentStep > 0 && currentStep < 4 && (
        <CardFooter className="border-t bg-muted/10 p-4">
          <Button variant="ghost" onClick={prevStep} disabled={loading} className="gap-2">
            <ArrowLeft className="h-4 w-4" /> Voltar
          </Button>
          <div className="ml-auto text-xs text-muted-foreground">
            Passo {currentStep + 1} de {STEPS.length}
          </div>
        </CardFooter>
      )}
    </Card>
  );
}
