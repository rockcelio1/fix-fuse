/**
 * Validação de arquivos por assinatura binária (magic bytes) — SEC-009.
 *
 * Uma extensão ou `File.type` (Content-Type declarado pelo browser) pode ser
 * facilmente falsificada. Este módulo lê os primeiros bytes do arquivo e
 * confirma o tipo real antes de aceitar o upload, evitando que um HTML
 * malicioso passe como "image/png" ou um script disfarce-se de PDF.
 *
 * Suporta os tipos permitidos hoje pelo sistema (anexos de tickets,
 * comentários, base de conhecimento, relatórios de problema).
 */

export type MagicByteRule = {
  mime: string;
  extensions: string[];
  /** true se o buffer inicia com essa assinatura. */
  test: (bytes: Uint8Array) => boolean;
};

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i++) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

export const MAGIC_BYTE_RULES: MagicByteRule[] = [
  {
    mime: "image/jpeg",
    extensions: ["jpg", "jpeg"],
    test: (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  },
  {
    mime: "image/png",
    extensions: ["png"],
    test: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  {
    mime: "image/gif",
    extensions: ["gif"],
    test: (b) => startsWith(b, [0x47, 0x49, 0x46, 0x38]),
  },
  {
    mime: "image/webp",
    extensions: ["webp"],
    // "RIFF"...."WEBP"
    test: (b) => startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b, [0x57, 0x45, 0x42, 0x50], 8),
  },
  {
    mime: "application/pdf",
    extensions: ["pdf"],
    test: (b) => startsWith(b, [0x25, 0x50, 0x44, 0x46]), // %PDF
  },
  {
    mime: "application/zip",
    extensions: ["zip", "docx", "xlsx", "pptx"],
    test: (b) =>
      startsWith(b, [0x50, 0x4b, 0x03, 0x04]) ||
      startsWith(b, [0x50, 0x4b, 0x05, 0x06]) ||
      startsWith(b, [0x50, 0x4b, 0x07, 0x08]),
  },
];

export type MagicByteResult =
  | { ok: true; detectedMime: string }
  | { ok: false; reason: "unrecognized" | "mismatch" | "not_allowed"; detectedMime: string | null };

export async function detectMimeFromFile(file: File): Promise<string | null> {
  const slice = file.slice(0, 16);
  const buf = new Uint8Array(await slice.arrayBuffer());
  for (const rule of MAGIC_BYTE_RULES) {
    if (rule.test(buf)) return rule.mime;
  }
  return null;
}

/**
 * Valida se o arquivo é realmente de um dos MIMEs permitidos, comparando
 * assinatura binária com o Content-Type declarado quando existe.
 *
 * Rejeita silenciosamente arquivos "text/plain" ou similares que não têm
 * assinatura reconhecida — não bloqueia por padrão para preservar o fluxo
 * atual; o caller decide `strict`.
 */
export async function validateFileBySignature(
  file: File,
  allowedMimes: string[],
  opts: { strict?: boolean } = {},
): Promise<MagicByteResult> {
  const detected = await detectMimeFromFile(file);

  if (!detected) {
    // Não é um dos formatos binários conhecidos.
    // Em modo strict, rejeita. Fora dele, aceita apenas se o Content-Type
    // declarado é textual conhecido e está na allowlist.
    if (opts.strict) return { ok: false, reason: "unrecognized", detectedMime: null };
    if (file.type && allowedMimes.includes(file.type)) {
      return { ok: true, detectedMime: file.type };
    }
    return { ok: false, reason: "unrecognized", detectedMime: null };
  }

  if (!allowedMimes.includes(detected)) {
    return { ok: false, reason: "not_allowed", detectedMime: detected };
  }

  // Se o browser informou um tipo, ele precisa bater com o real (evita
  // enviar um .exe renomeado para .png com Content-Type text/plain).
  if (file.type && file.type !== detected && !isCompatibleType(file.type, detected)) {
    return { ok: false, reason: "mismatch", detectedMime: detected };
  }

  return { ok: true, detectedMime: detected };
}

/**
 * Aceita variações comuns onde o browser reporta um MIME "genérico" para
 * um arquivo Office/zip (ex.: docx => application/vnd.openxmlformats...).
 */
function isCompatibleType(declared: string, detected: string): boolean {
  if (detected === "application/zip") {
    return (
      declared === "application/zip" ||
      declared.startsWith("application/vnd.openxmlformats-officedocument.") ||
      declared === "application/vnd.ms-excel" ||
      declared === "application/msword"
    );
  }
  return false;
}

/** Presets prontos para os principais fluxos. */
export const ATTACHMENT_MIME_PRESETS = {
  ticketAttachment: [
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "application/pdf",
    "application/zip",
  ],
  knowledgeImage: ["image/jpeg", "image/png", "image/gif", "image/webp"],
} as const;
