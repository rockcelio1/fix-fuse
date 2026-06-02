import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import facomLogoAsset from "@/assets/logo-chamados-facom.png.asset.json";

const DEFAULT_LOGO_URL = facomLogoAsset.url;
const DEFAULT_APP_NAME = "CHAMADOS FACOM";
const CACHE_KEY = "branding:v1";

export interface Branding {
  logoUrl: string;
  appName: string;
}

const DEFAULT_BRANDING: Branding = {
  logoUrl: DEFAULT_LOGO_URL,
  appName: DEFAULT_APP_NAME,
};

function readCache(): Branding | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.logoUrl && parsed?.appName) return parsed as Branding;
  } catch {}
  return null;
}

/**
 * Hook que carrega a identidade visual atual do banco (system_settings.branding)
 * com fallback para a logo padrão empacotada. Aplica cache-busting automático
 * pelo timestamp salvo no JSONB toda vez que o admin atualiza a imagem.
 */
export function useBranding(): Branding {
  const [branding, setBranding] = useState<Branding>(() => readCache() ?? DEFAULT_BRANDING);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("system_settings")
        .select("value")
        .eq("key", "branding")
        .maybeSingle();
      if (cancelled || error || !data?.value) return;
      const v = data.value as Record<string, unknown>;
      const next: Branding = {
        logoUrl: (typeof v.logo_url === "string" && v.logo_url) || DEFAULT_LOGO_URL,
        appName: (typeof v.app_name === "string" && v.app_name) || DEFAULT_APP_NAME,
      };
      setBranding(next);
      try {
        sessionStorage.setItem(CACHE_KEY, JSON.stringify(next));
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return branding;
}
