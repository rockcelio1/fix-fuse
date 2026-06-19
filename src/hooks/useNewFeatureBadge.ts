/**
 * useNewFeatureBadge — verifica se uma feature ainda deve exibir a tarja "NOVO"
 * para o usuário atual. Regras:
 *  - Existe release ativa em `system_feature_releases` com `feature_key`.
 *  - `now() < released_at + expires_after_days`.
 *  - Não existe registro em `user_feature_release_views` para esse usuário.
 *
 * Marca como visto chamando `markSeen()`. Mantém cache em sessionStorage
 * para evitar refetch em cada render.
 */
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

interface ReleaseRow {
  feature_key: string;
  released_at: string;
  expires_after_days: number;
  active: boolean;
}

const CACHE_KEY = "newFeatureBadge:v1";
const TTL_MS = 5 * 60_000;

interface Cache {
  at: number;
  userId: string | null;
  releases: ReleaseRow[];
  seen: string[];
}

function readCache(): Cache | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as Cache;
    if (Date.now() - c.at > TTL_MS) return null;
    return c;
  } catch { return null; }
}
function writeCache(c: Cache) {
  try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch { /* ignore */ }
}
export function invalidateNewFeatureBadgeCache() {
  try { sessionStorage.removeItem(CACHE_KEY); } catch { /* ignore */ }
}

async function loadAll(): Promise<Cache> {
  const cached = readCache();
  if (cached) return cached;
  const { data: u } = await supabase.auth.getUser();
  const userId = u.user?.id ?? null;
  const [rel, seen] = await Promise.all([
    supabase.from("system_feature_releases").select("feature_key, released_at, expires_after_days, active").eq("active", true),
    userId
      ? supabase.from("user_feature_release_views").select("feature_key").eq("user_id", userId)
      : Promise.resolve({ data: [] as { feature_key: string }[] }),
  ]);
  const c: Cache = {
    at: Date.now(),
    userId,
    releases: (rel.data as ReleaseRow[]) ?? [],
    seen: (seen.data as { feature_key: string }[] | undefined)?.map((s) => s.feature_key) ?? [],
  };
  writeCache(c);
  return c;
}

export function useNewFeatureBadge(featureKey: string) {
  const [isNew, setIsNew] = useState(false);

  useEffect(() => {
    let mounted = true;
    void loadAll().then((c) => {
      if (!mounted) return;
      const rel = c.releases.find((r) => r.feature_key === featureKey);
      if (!rel) return setIsNew(false);
      const expires = new Date(rel.released_at).getTime() + rel.expires_after_days * 24 * 3600_000;
      if (Date.now() > expires) return setIsNew(false);
      if (c.seen.includes(featureKey)) return setIsNew(false);
      setIsNew(true);
    });
    return () => { mounted = false; };
  }, [featureKey]);

  const markSeen = useCallback(async () => {
    if (!isNew) return;
    setIsNew(false);
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    await supabase
      .from("user_feature_release_views")
      .upsert({ user_id: u.user.id, feature_key: featureKey, seen_at: new Date().toISOString() });
    invalidateNewFeatureBadgeCache();
  }, [isNew, featureKey]);

  return { isNew, markSeen };
}
