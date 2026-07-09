/**
 * Helpers de pseudonimização para logs (SEC-019 / LGPD).
 *
 * Objetivo: nunca gravar e-mails, nomes completos ou telefones em claro em
 * logs de observabilidade, mantendo capacidade de correlação.
 *
 * Exemplos:
 *   maskEmail("joao.silva@ufu.br") => "j***a@ufu.br"
 *   maskName("João da Silva")     => "J*** S***"
 *   maskPhone("+55 34 99999-0000") => "+55 34 ****-0000"
 */

export function maskEmail(email: string | null | undefined): string {
  if (!email || typeof email !== "string") return "";
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  if (local.length <= 2) return `${local[0] ?? "*"}***@${domain}`;
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

export function maskName(name: string | null | undefined): string {
  if (!name || typeof name !== "string") return "";
  return name
    .trim()
    .split(/\s+/)
    .map((part) => (part.length <= 1 ? part : `${part[0]}***`))
    .join(" ");
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "****";
  return `****${digits.slice(-4)}`;
}

export function maskDocument(doc: string | null | undefined): string {
  if (!doc) return "";
  const digits = doc.replace(/\D/g, "");
  if (digits.length < 4) return "***";
  return `***${digits.slice(-3)}`;
}

/**
 * Aplica pseudonimização a um objeto plano.
 * Campos comuns (email, phone, cpf, full_name, name) são mascarados.
 */
export function pseudonymize<T extends Record<string, unknown>>(payload: T): T {
  const clone: Record<string, unknown> = { ...payload };
  for (const key of Object.keys(clone)) {
    const value = clone[key];
    if (typeof value !== "string") continue;
    const lower = key.toLowerCase();
    if (lower.includes("email")) clone[key] = maskEmail(value);
    else if (lower.includes("phone") || lower.includes("telefone")) clone[key] = maskPhone(value);
    else if (lower.includes("cpf") || lower.includes("document")) clone[key] = maskDocument(value);
    else if (lower.includes("name") || lower === "full_name") clone[key] = maskName(value);
  }
  return clone as T;
}
