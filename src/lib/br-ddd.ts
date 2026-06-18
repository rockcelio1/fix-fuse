// Lista oficial de DDDs válidos no Brasil
// Fonte: Anatel — Plano Geral de Códigos Nacionais (PGCN)
// Mantém apenas DDDs realmente em uso. Utilizado para validar o
// campo de telefone do solicitante em chamados.

export const BR_DDDS: readonly string[] = [
  // Sudeste — São Paulo
  "11", "12", "13", "14", "15", "16", "17", "18", "19",
  // Sudeste — Rio de Janeiro
  "21", "22", "24",
  // Sudeste — Espírito Santo
  "27", "28",
  // Sudeste — Minas Gerais
  "31", "32", "33", "34", "35", "37", "38",
  // Sul — Paraná
  "41", "42", "43", "44", "45", "46",
  // Sul — Santa Catarina
  "47", "48", "49",
  // Sul — Rio Grande do Sul
  "51", "53", "54", "55",
  // Centro-Oeste — DF/Goiás
  "61", "62", "64",
  // Centro-Oeste — Tocantins
  "63",
  // Centro-Oeste — Mato Grosso
  "65", "66",
  // Centro-Oeste — Mato Grosso do Sul
  "67",
  // Norte — Rondônia / Acre
  "69", "68",
  // Nordeste — Bahia
  "71", "73", "74", "75", "77",
  // Nordeste — Sergipe
  "79",
  // Nordeste — Pernambuco
  "81", "87",
  // Nordeste — Alagoas
  "82",
  // Nordeste — Paraíba
  "83",
  // Nordeste — Rio Grande do Norte
  "84",
  // Nordeste — Ceará
  "85", "88",
  // Nordeste — Piauí
  "86", "89",
  // Norte — Pará
  "91", "93", "94",
  // Norte — Amazonas
  "92", "97",
  // Norte — Roraima
  "95",
  // Norte — Amapá
  "96",
  // Nordeste — Maranhão
  "98", "99",
] as const;

const DDD_SET = new Set<string>(BR_DDDS);

export function isValidDDD(ddd: string): boolean {
  return DDD_SET.has(ddd);
}
