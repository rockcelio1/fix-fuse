import { supabase } from "@/integrations/supabase/client";
import type { PendingAttachment } from "@/components/tickets/AttachmentComposer";
import { ALLOWED_EXT, ALLOWED_MIME, MAX_FILE_SIZE, MAX_FILES, MAX_TOTAL_SIZE } from "@/components/tickets/AttachmentComposer";
import { validateFileBySignature, ATTACHMENT_MIME_PRESETS } from "@/lib/security/magic-bytes";

function extOf(name: string) {
  const m = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : "";
}

function safeBaseName(name: string) {
  return name.replace(/[^\w.\- ]+/g, "_").slice(0, 120);
}

export interface UploadCommentAttachmentsParams {
  ticketId: string;
  commentId: string;
  uploaderId: string;
  attachments: PendingAttachment[];
}

export interface UploadResult {
  success: number;
  failed: { name: string; error: string }[];
}

/**
 * Faz upload dos anexos de um comentário no bucket `ticket-attachments` e
 * registra cada arquivo em `public.ticket_attachments`. Tolerante a falhas
 * individuais — nunca derruba o comentário já salvo.
 */
export async function uploadCommentAttachments(
  params: UploadCommentAttachmentsParams,
): Promise<UploadResult> {
  const { ticketId, commentId, uploaderId, attachments } = params;
  const result: UploadResult = { success: 0, failed: [] };

  if (!attachments.length) return result;
  if (attachments.length > MAX_FILES) {
    return { success: 0, failed: attachments.map((a) => ({ name: a.file.name, error: "Limite de 10 arquivos." })) };
  }
  const total = attachments.reduce((s, a) => s + a.file.size, 0);
  if (total > MAX_TOTAL_SIZE) {
    return { success: 0, failed: attachments.map((a) => ({ name: a.file.name, error: "Total acima de 50 MB." })) };
  }

  // Importa o roteador de armazenamento de forma assíncrona para não criar
  // dependência circular com o cliente do Supabase.
  const { tryUploadAttachment, STORAGE_FEATURES } = await import(
    "@/services/fileStorageService"
  );

  for (const att of attachments) {
    const ext = extOf(att.file.name);
    try {
      if (att.file.size > MAX_FILE_SIZE) throw new Error("Acima de 10 MB.");
      if (!ALLOWED_EXT.has(ext) && !ALLOWED_MIME.has(att.file.type)) {
        throw new Error("Formato não permitido.");
      }

      // SEC-009: valida por assinatura binária (magic bytes) além do MIME
      // declarado. Não bloqueia formatos legítimos textuais fora do preset.
      const sig = await validateFileBySignature(
        att.file,
        [...ATTACHMENT_MIME_PRESETS.ticketAttachment],
      );
      if (!sig.ok && sig.reason !== "unrecognized") {
        throw new Error("Conteúdo do arquivo não corresponde ao tipo declarado.");
      }

      // Tenta OneDrive (se rota configurada). Caso contrário ou em fallback,
      // segue para o upload tradicional no bucket existente.
      let routed: { provider: "system_default" | "onedrive"; fallbackReason?: string } = { provider: "system_default" };
      try {
        const r = await tryUploadAttachment({
          featureKey: STORAGE_FEATURES.ticketCommentAttachment,
          file: att.file,
          ticketId,
          commentId,
        });
        routed = r as any;
      } catch (err: any) {
        // Fallback disabled → propaga erro para o caller.
        throw err;
      }

      if (routed.provider === "onedrive") {
        result.success++;
        continue;
      }

      const storedName = `${crypto.randomUUID()}.${ext || "bin"}`;
      const path = `${ticketId}/${commentId}/${storedName}`;

      const up = await supabase.storage
        .from("ticket-attachments")
        .upload(path, att.file, {
          cacheControl: "3600",
          upsert: false,
          contentType: att.file.type || undefined,
        });
      if (up.error) throw up.error;

      const ins = await supabase.from("ticket_attachments").insert({
        ticket_id: ticketId,
        comment_id: commentId,
        uploader_id: uploaderId,
        storage_path: path,
        file_name: safeBaseName(att.file.name),
        file_size: att.file.size,
        mime_type: att.file.type || null,
        is_internal: false,
        storage_provider: "system_default",
        storage_provider_requested: routed.fallbackReason ? "onedrive" : "system_default",
        storage_provider_effective: "system_default",
        fallback_reason: routed.fallbackReason ?? null,
      } as any);
      if (ins.error) throw ins.error;

      result.success++;
    } catch (err: any) {
      result.failed.push({ name: att.file.name, error: err?.message || String(err) });
    }
  }

  return result;
}

/**
 * Cache de URLs assinadas em memória. Evita regenerar a mesma URL a cada
 * re-render de `CommentAttachments`. Cada entrada expira ~5 min antes do TTL
 * real para garantir margem de segurança.
 */
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

/** Gera URL assinada (1h) para visualização/download de um anexo privado. */
export async function getAttachmentSignedUrl(path: string, expiresIn = 60 * 60): Promise<string | null> {
  const now = Date.now();
  const cached = signedUrlCache.get(path);
  if (cached && cached.expiresAt > now) return cached.url;

  const { data, error } = await supabase.storage
    .from("ticket-attachments")
    .createSignedUrl(path, expiresIn);
  if (error) return null;

  // Mantém em cache até 5 min antes de expirar.
  signedUrlCache.set(path, {
    url: data.signedUrl,
    expiresAt: now + Math.max(0, (expiresIn - 300)) * 1000,
  });
  return data.signedUrl;
}
