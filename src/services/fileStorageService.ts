/**
 * fileStorageService
 *
 * Camada única de decisão de armazenamento de arquivos do sistema.
 *
 * Nesta Fase 1 da integração OneDrive, o serviço:
 *  - Consulta `storage_feature_routes` para descobrir o provider configurado para a feature.
 *  - Aplica feature flags (VITE_ENABLE_ONEDRIVE_STORAGE / *_ROUTING).
 *  - Se OneDrive estiver desligado, indisponível, ou rota for `system_default`/`inherit`,
 *    devolve o provider efetivo `system_default` para que o chamador continue
 *    usando o fluxo atual de upload (Supabase Storage existente). Nada muda.
 *  - Não faz uploads para o OneDrive nesta fase (as edge functions de upload
 *    serão adicionadas em uma fase seguinte). Aqui só decidimos para onde iria.
 *
 * Garantias:
 *  - Sem flags ligadas, este serviço sempre devolve `system_default` e o sistema
 *    se comporta exatamente como hoje.
 *  - Nunca expõe tokens, nem consulta o provider remoto.
 */

import { supabase } from "@/integrations/supabase/client";

export type StorageProvider = "system_default" | "onedrive" | "disabled" | "inherit";
export type EffectiveProvider = "system_default" | "onedrive" | "disabled";

export const STORAGE_FEATURES = {
  ticketAttachment: "ticket_attachment",
  ticketCommentAttachment: "ticket_comment_attachment",
} as const;

export type StorageFeatureKey =
  (typeof STORAGE_FEATURES)[keyof typeof STORAGE_FEATURES];

export interface StorageRouteDecision {
  featureKey: StorageFeatureKey;
  providerRequested: StorageProvider;
  providerEffective: EffectiveProvider;
  folderTemplate: string | null;
  fallbackReason?: string;
}

const ONEDRIVE_ENABLED =
  (import.meta as any).env?.VITE_ENABLE_ONEDRIVE_STORAGE === "true";
const ROUTING_ENABLED =
  (import.meta as any).env?.VITE_ENABLE_ONEDRIVE_STORAGE_ROUTING === "true";

interface RouteRow {
  feature_key: string;
  provider: StorageProvider;
  folder_template: string | null;
  enabled: boolean;
}

const routeCache = new Map<string, { value: RouteRow | null; at: number }>();
const ROUTE_TTL_MS = 60_000;

async function loadRoute(featureKey: StorageFeatureKey): Promise<RouteRow | null> {
  const cached = routeCache.get(featureKey);
  if (cached && Date.now() - cached.at < ROUTE_TTL_MS) return cached.value;

  const { data, error } = await supabase
    .from("storage_feature_routes")
    .select("feature_key, provider, folder_template, enabled")
    .eq("feature_key", featureKey)
    .maybeSingle();

  if (error) {
    // Falha de leitura nunca deve quebrar upload: cai para system_default.
    routeCache.set(featureKey, { value: null, at: Date.now() });
    return null;
  }
  const row = (data ?? null) as RouteRow | null;
  routeCache.set(featureKey, { value: row, at: Date.now() });
  return row;
}

/**
 * Decide para onde um arquivo desta feature deveria ir.
 * Resultado sempre seguro mesmo quando as feature flags estão desligadas.
 */
export async function resolveStorageRoute(
  featureKey: StorageFeatureKey
): Promise<StorageRouteDecision> {
  if (!ONEDRIVE_ENABLED || !ROUTING_ENABLED) {
    return {
      featureKey,
      providerRequested: "system_default",
      providerEffective: "system_default",
      folderTemplate: null,
      fallbackReason: "feature_flag_off",
    };
  }

  const row = await loadRoute(featureKey);
  if (!row || !row.enabled || row.provider === "inherit" || row.provider === "system_default") {
    return {
      featureKey,
      providerRequested: row?.provider ?? "system_default",
      providerEffective: "system_default",
      folderTemplate: row?.folder_template ?? null,
    };
  }

  if (row.provider === "disabled") {
    return {
      featureKey,
      providerRequested: "disabled",
      providerEffective: "disabled",
      folderTemplate: row.folder_template,
    };
  }

  // provider === 'onedrive'. As edge functions de upload virão na próxima fase;
  // por ora caímos para system_default com motivo explícito para auditoria.
  return {
    featureKey,
    providerRequested: "onedrive",
    providerEffective: "system_default",
    folderTemplate: row.folder_template,
    fallbackReason: "onedrive_upload_not_implemented_yet",
  };
}

/**
 * Limpa o cache local (útil após alterações administrativas).
 */
export function invalidateStorageRouteCache() {
  routeCache.clear();
}
