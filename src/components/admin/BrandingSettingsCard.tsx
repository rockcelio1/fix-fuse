import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Image as ImageIcon, Loader2, Save, RotateCcw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import facomLogoAsset from "@/assets/logo-chamados-facom.png.asset.json";

const DEFAULT_LOGO_URL = facomLogoAsset.url;
const DEFAULT_APP_NAME = "CHAMADOS FACOM";

/**
 * Card de administração da identidade visual (logo da tela de login + nome).
 * Edita o registro `branding` em `system_settings` sem precisar mexer no código.
 */
export function BrandingSettingsCard() {
  const [logoUrl, setLogoUrl] = useState(DEFAULT_LOGO_URL);
  const [appName, setAppName] = useState(DEFAULT_APP_NAME);
  const [originalLogoUrl, setOriginalLogoUrl] = useState(DEFAULT_LOGO_URL);
  const [originalAppName, setOriginalAppName] = useState(DEFAULT_APP_NAME);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("system_settings")
        .select("value")
        .eq("key", "branding")
        .maybeSingle();
      const v = (data?.value as Record<string, unknown> | null) ?? {};
      const nextLogo = (typeof v.logo_url === "string" && v.logo_url) || DEFAULT_LOGO_URL;
      const nextName = (typeof v.app_name === "string" && v.app_name) || DEFAULT_APP_NAME;
      setLogoUrl(nextLogo);
      setAppName(nextName);
      setOriginalLogoUrl(nextLogo);
      setOriginalAppName(nextName);
      setLoading(false);
    })();
  }, []);

  const handleSave = async () => {
    const trimmedUrl = logoUrl.trim();
    const trimmedName = appName.trim();
    if (!trimmedUrl) {
      toast.error("Informe a URL da logo.");
      return;
    }
    if (!trimmedName) {
      toast.error("Informe o nome do aplicativo.");
      return;
    }
    try {
      // Aceita URLs absolutas e caminhos relativos (CDN interno /__l5e/...)
      if (!trimmedUrl.startsWith("/")) {
        new URL(trimmedUrl);
      }
    } catch {
      toast.error("URL da logo inválida.");
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase
        .from("system_settings")
        .update({
          value: { logo_url: trimmedUrl, app_name: trimmedName },
          updated_at: new Date().toISOString(),
        })
        .eq("key", "branding");
      if (error) throw error;
      setOriginalLogoUrl(trimmedUrl);
      setOriginalAppName(trimmedName);
      try {
        sessionStorage.removeItem("branding:v1");
      } catch {}
      toast.success("Identidade visual atualizada. Recarregue a tela de login para conferir.");
    } catch (error: any) {
      toast.error(error?.message || "Não foi possível salvar a identidade visual.");
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = () => {
    setLogoUrl(DEFAULT_LOGO_URL);
    setAppName(DEFAULT_APP_NAME);
  };

  const dirty = logoUrl !== originalLogoUrl || appName !== originalAppName;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <ImageIcon className="h-5 w-5 text-primary" />
          <CardTitle>Identidade Visual</CardTitle>
        </div>
        <CardDescription>
          Atualize a logo e o nome exibidos na tela de login e nos e-mails do sistema.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
          </div>
        ) : (
          <>
            <div className="flex items-center justify-center p-4 bg-muted/40 rounded-lg border">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt="Pré-visualização da logo"
                  className="h-24 w-auto object-contain"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.opacity = "0.3";
                  }}
                />
              ) : (
                <span className="text-xs text-muted-foreground">Sem logo</span>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="branding-app-name">Nome do aplicativo</Label>
              <Input
                id="branding-app-name"
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                placeholder="CHAMADOS FACOM"
                maxLength={60}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="branding-logo-url">URL da logo</Label>
              <Input
                id="branding-logo-url"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://... ou /caminho/da/logo.png"
              />
              <p className="text-xs text-muted-foreground">
                Hospede a imagem em uma URL pública (PNG ou SVG, fundo transparente recomendado) e cole o link aqui.
                A logo padrão é restaurada usando o botão abaixo.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button onClick={handleSave} disabled={saving || !dirty}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                Salvar alterações
              </Button>
              <Button variant="outline" type="button" onClick={handleResetDefault} disabled={saving}>
                <RotateCcw className="mr-2 h-4 w-4" /> Usar logo padrão
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default BrandingSettingsCard;
