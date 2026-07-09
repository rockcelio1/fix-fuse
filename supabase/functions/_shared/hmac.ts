/**
 * Verificação HMAC-SHA256 opcional para endpoints públicos (SEC-005).
 *
 * Cabeçalho esperado (formato Stripe-like):
 *   X-Signature: t=<epoch_seconds>,v1=<hex_hmac_sha256>
 *
 * Base assinada: `${t}.${rawBody}`
 *
 * Se `secret` for vazio/undefined, a verificação é considerada NÃO configurada
 * e a função retorna `{ ok: true, configured: false }` — o caller decide se
 * exige ou não. Isso permite ativar HMAC via secret sem quebrar callers legacy
 * durante a migração.
 */

export type HmacResult =
  | { ok: true; configured: boolean }
  | { ok: false; status: number; error: string };

const encoder = new TextEncoder();

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    const byte = parseInt(hex.substr(i * 2, 2), 16);
    if (Number.isNaN(byte)) return null;
    out[i] = byte;
  }
  return out;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function hmacSha256Hex(secret: string, message: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return new Uint8Array(sig);
}

export async function verifyHmacSignature(
  req: Request,
  rawBody: string,
  opts: { secret?: string | null; maxSkewSeconds?: number; headerName?: string } = {},
): Promise<HmacResult> {
  const secret = opts.secret ?? Deno.env.get("EDGE_HMAC_SECRET") ?? "";
  if (!secret) return { ok: true, configured: false };

  const headerName = opts.headerName ?? "x-signature";
  const maxSkew = opts.maxSkewSeconds ?? 300;
  const header = req.headers.get(headerName);
  if (!header) return { ok: false, status: 401, error: "Assinatura ausente." };

  const parts = Object.fromEntries(
    header.split(",").map((kv) => {
      const idx = kv.indexOf("=");
      return idx === -1 ? [kv.trim(), ""] : [kv.slice(0, idx).trim(), kv.slice(idx + 1).trim()];
    }),
  );
  const t = Number(parts.t);
  const v1 = String(parts.v1 ?? "");
  if (!t || !v1) return { ok: false, status: 401, error: "Assinatura malformada." };

  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - t) > maxSkew) {
    return { ok: false, status: 401, error: "Assinatura expirada." };
  }

  const expected = await hmacSha256Hex(secret, `${t}.${rawBody}`);
  const provided = hexToBytes(v1);
  if (!provided || !timingSafeEqual(expected, provided)) {
    return { ok: false, status: 401, error: "Assinatura inválida." };
  }

  return { ok: true, configured: true };
}
