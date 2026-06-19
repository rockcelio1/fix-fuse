/**
 * fileStorageService — Fase 2
 *
 * Decide e executa o destino de um upload de anexo:
 *  - Consulta `storage_feature_routes` para a feature.
 *  - Se OneDrive estiver habilitado por flag E a rota mandar `onedrive`, faz
 *    upload pela edge function `onedrive-upload` (registra metadado e tudo).
 *  - Em falha do OneDrive, aplica fallback:
 *      * `system_default` (padrão): devolve `effective='system_default'` e o
 *        caller fará o upload tradicional para o bucket existente.
 *      * `disabled`: lança erro para o caller exibir mensagem.
 *  - Para download, devolve URL temporária de cada provider.
 *
 * Sem feature flag ligada, o serviço sempre devolve `system_default` e o
 * sistema se comporta exatamente como antes.
 */

import { supabase } from "@/integrations/supabase/client";

export type StorageProvider = "system_default" | "onedrive" | "disabled" | "inherit";
export type EffectiveProvider = "system_default" | "onedrive" | "disabled";

export const STORAGE_FEATURES = {
  ticketAttachment: "ticket_attachment",
  ticketCommentAttachment: "ticket_comment_attachment",
  ticketScreenshot: "ticket_screenshot",
} as const;

export type StorageFeatureKey =
  (typeof STORAGE_FEATURES)[keyof typeof STORAGE_FEATURES];

/**
 * Enfileira um anexo que caiu para o bucket Supabase (fallback) para um novo
 * retry futuro pelo `onedrive-retry-worker`. Idempotente: se já existir um
 * item ativo (`pending`/`processing`) para o mesmo attachment, não duplica.
 */
export async function enqueueRetryAfterFallback(params: {
  attachmentId: string;
  ticketId: string;
  commentId?: string | null;
  featureKey: StorageFeatureKey;
  storagePath: string;
  fileName: string;
  fileSize?: number | null;
  mimeType?: string | null;
  fallbackReason?: string;
  errorCode?: string;
}): Promise<void> {
  try {
    const { data: existing } = await supabase
      .from("onedrive_upload_queue" as any)
      .select("id")
      .eq("attachment_id", params.attachmentId)
      .in("status", ["pending", "processing"])
      .maybeSingle();
    if (existing) return;

    const route = await loadRoute(params.featureKey);
    const { data: u } = await supabase.auth.getUser();

    await supabase.rpc("enqueue_onedrive_retry" as any, {
      p_attachment_id: params.attachmentId,
      p_ticket_id: params.ticketId,
      p_comment_id: params.commentId ?? null,
      p_feature_key: params.featureKey,
      p_folder_template: route?.folder_template ?? null,
      p_target_path: null,
      p_file_name: params.fileName,
      p_file_size: params.fileSize ?? null,
      p_mime_type: params.mimeType ?? null,
      p_bucket_name: "ticket-attachments",
      p_storage_path: params.storagePath,
      p_last_error: params.fallbackReason ?? "fallback",
      p_last_error_code: params.errorCode ?? "fallback",
      p_created_by: u.user?.id ?? null,
    } as any);
  } catch (err) {
    console.warn("[fileStorageService] enqueueRetryAfterFallback failed", err);
  }
}

export interface StorageRouteDecision {
  featureKey: StorageFeatureKey;
  providerRequested: StorageProvider;
  providerEffective: EffectiveProvider;
  folderTemplate: string | null;
  fallbackReason?: string;
}

export interface UploadResult {
  provider: EffectiveProvider;
  attachmentId?: string; // se OneDrive registrou direto
  onedriveItemId?: string;
  webUrl?: string;
  /** Quando OneDrive falhou e caímos para system_default, registra o motivo. */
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
interface SettingsRow {
  fallback_mode: "disabled" | "system_default";
  status: string;
}

const routeCache = new Map<string, { value: RouteRow | null; at: number }>();
let settingsCache: { value: SettingsRow | null; at: number } | null = null;
const TTL_MS = 60_000;

async function loadRoute(featureKey: StorageFeatureKey): Promise<RouteRow | null> {
  const c = routeCache.get(featureKey);
  if (c && Date.now() - c.at < TTL_MS) return c.value;
  const { data } = await supabase
    .from("storage_feature_routes")
    .select("feature_key, provider, folder_template, enabled")
    .eq("feature_key", featureKey)
    .maybeSingle();
  routeCache.set(featureKey, { value: (data as any) ?? null, at: Date.now() });
  return (data as any) ?? null;
}

async function loadSettings(): Promise<SettingsRow | null> {
  if (settingsCache && Date.now() - settingsCache.at < TTL_MS) return settingsCache.value;
  const { data } = await supabase
    .from("storage_integration_settings")
    .select("fallback_mode, status")
    .maybeSingle();
  settingsCache = { value: (data as any) ?? null, at: Date.now() };
  return (data as any) ?? null;
}

export function invalidateStorageRouteCache() {
  routeCache.clear();
  settingsCache = null;
}

export async function resolveStorageRoute(
  featureKey: StorageFeatureKey,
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
  return {
    featureKey,
    providerRequested: "onedrive",
    providerEffective: "onedrive",
    folderTemplate: row.folder_template,
  };
}

export interface UploadParams {
  featureKey: StorageFeatureKey;
  file: File;
  ticketId: string;
  commentId?: string | null;
}

/**
 * Tenta fazer upload no provider configurado. Retorna o que foi feito.
 *
 * - Se OneDrive falhar e fallback for `system_default`, devolve
 *   `provider='system_default'` com `fallbackReason` preenchido — o caller
 *   então faz o upload tradicional. Se fallback for `disabled`, lança erro.
 * - Se a rota efetiva já for `system_default`, devolve imediatamente sem
 *   tocar no OneDrive (caller faz o upload tradicional).
 */
export async function tryUploadAttachment(p: UploadParams): Promise<UploadResult> {
  const decision = await resolveStorageRoute(p.featureKey);
  if (decision.providerEffective === "disabled") {
    throw new Error("Armazenamento desativado para esta funcionalidade.");
  }
  if (decision.providerEffective !== "onedrive") {
    return { provider: "system_default" };
  }

  try {
    const form = new FormData();
    form.append("file", p.file, p.file.name);
    form.append("ticket_id", p.ticketId);
    if (p.commentId) form.append("comment_id", p.commentId);
    form.append("feature_key", p.featureKey);
    if (decision.folderTemplate) form.append("folder_path", decision.folderTemplate);

    const { data, error } = await supabase.functions.invoke("onedrive-upload", {
      body: form,
    });
    if (error || !data || (data as any).error) {
      throw new Error((data as any)?.error || error?.message || "onedrive_failed");
    }
    return {
      provider: "onedrive",
      attachmentId: (data as any).attachment_id,
      onedriveItemId: (data as any).onedrive_item_id,
      webUrl: (data as any).web_url,
    };
  } catch (err: any) {
    const settings = await loadSettings();
    if ((settings?.fallback_mode ?? "system_default") === "system_default") {
      return {
        provider: "system_default",
        fallbackReason: err?.message ?? "onedrive_error",
      };
    }
    throw err;
  }
}

/**
 * Devolve URL temporária para visualizar/baixar um anexo. Para anexos
 * `system_default`, usa Supabase Storage signed URL (compatível com o
 * comportamento atual). Para anexos OneDrive, chama a edge function.
 */
export async function getAttachmentDownloadUrl(attachment: {
  id: string;
  storage_path: string;
  storage_provider?: string | null;
}): Promise<string | null> {
  if ((attachment.storage_provider ?? "system_default") !== "onedrive") {
    const { data } = await supabase.storage
      .from("ticket-attachments")
      .createSignedUrl(attachment.storage_path, 60 * 60);
    return data?.signedUrl ?? null;
  }
  const { data, error } = await supabase.functions.invoke("onedrive-download", {
    method: "GET",
    body: undefined,
    headers: undefined,
    // supabase-js permite passar query via path
  } as any);
  // supabase.functions.invoke não tem query — fallback para fetch direto
  if (error || !data) {
    return fetchOneDriveUrl(attachment.id);
  }
  return (data as any)?.url ?? null;
}

async function fetchOneDriveUrl(attachmentId: string): Promise<string | null> {
  const { data: sess } = await supabase.auth.getSession();
  const token = sess.session?.access_token;
  if (!token) return null;
  const url = `${(import.meta as any).env.VITE_SUPABASE_URL}/functions/v1/onedrive-download?attachment_id=${encodeURIComponent(attachmentId)}`;
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  const body = await r.json().catch(() => null);
  return body?.url ?? null;
}
