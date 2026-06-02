import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface FeatureRelease {
  key: string;
  released_at: string;
  ttl_hours: number;
  label: string | null;
}

let cachedReleases: Map<string, FeatureRelease> | null = null;
const subscribers = new Set<(m: Map<string, FeatureRelease>) => void>();

async function loadReleases() {
  const { data } = await supabase
    .from("feature_releases")
    .select("key, released_at, ttl_hours, label");
  const map = new Map<string, FeatureRelease>();
  (data ?? []).forEach((r: any) => map.set(r.key, r));
  cachedReleases = map;
  subscribers.forEach((cb) => cb(map));
}

let realtimeChannelInitialized = false;
function ensureRealtime() {
  if (realtimeChannelInitialized) return;
  realtimeChannelInitialized = true;
  supabase
    .channel("feature_releases:public")
    .on("postgres_changes", { event: "*", schema: "public", table: "feature_releases" }, () => {
      loadReleases();
    })
    .subscribe();
}

/**
 * Hook que lê todos os lançamentos de funcionalidades em tempo real.
 * Use junto com <NewBadge releasedAt={releases.get('chave')?.released_at} />.
 */
export function useFeatureReleases(): Map<string, FeatureRelease> {
  const [releases, setReleases] = useState<Map<string, FeatureRelease>>(
    () => cachedReleases ?? new Map()
  );

  useEffect(() => {
    const cb = (m: Map<string, FeatureRelease>) => setReleases(new Map(m));
    subscribers.add(cb);
    if (!cachedReleases) loadReleases();
    ensureRealtime();
    return () => {
      subscribers.delete(cb);
    };
  }, []);

  return releases;
}

export function useFeatureRelease(key: string): FeatureRelease | undefined {
  const releases = useFeatureReleases();
  return releases.get(key);
}
