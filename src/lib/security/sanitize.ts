/**
 * Utilitários de sanitização e escape para hardening de segurança web.
 *
 * Uso recomendado:
 *  - escapeHtml: para escapar conteúdo gerado por usuário antes de inserir em HTML cru
 *    (ex.: e-mails HTML, templates server-side).
 *  - sanitizeRichHtml: quando for indispensável renderizar HTML do usuário
 *    (ex.: dangerouslySetInnerHTML).
 *  - sanitizePlainText: remove tags/atributos perigosos preservando texto puro.
 *
 * IMPORTANTE: estes helpers são complementares — validação no servidor continua obrigatória.
 */
import DOMPurify from "dompurify";

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
  "/": "&#x2F;",
  "`": "&#x60;",
  "=": "&#x3D;",
};

export function escapeHtml(input: unknown): string {
  if (input === null || input === undefined) return "";
  return String(input).replace(/[&<>"'`=/]/g, (ch) => HTML_ESCAPES[ch] ?? ch);
}

const SAFE_TAGS = [
  "a", "b", "i", "em", "strong", "u", "p", "br", "ul", "ol", "li",
  "blockquote", "code", "pre", "h1", "h2", "h3", "h4", "h5", "h6",
  "span", "div", "img", "table", "thead", "tbody", "tr", "td", "th",
  "hr",
];

const SAFE_ATTRS = ["href", "src", "alt", "title", "target", "rel", "class"];

export function sanitizeRichHtml(html: string): string {
  if (!html) return "";
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: SAFE_TAGS,
    ALLOWED_ATTR: SAFE_ATTRS,
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: ["script", "style", "iframe", "object", "embed", "form"],
    FORBID_ATTR: ["onerror", "onclick", "onload", "onmouseover", "onfocus", "style"],
  });
}

export function sanitizePlainText(input: unknown): string {
  if (input === null || input === undefined) return "";
  const stripped = DOMPurify.sanitize(String(input), { ALLOWED_TAGS: [], ALLOWED_ATTR: [] });
  return stripped.trim();
}

export function isSafeUrl(url: string): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  if (trimmed.startsWith("javascript:")) return false;
  if (trimmed.startsWith("data:") && !trimmed.startsWith("data:image/")) return false;
  if (trimmed.startsWith("vbscript:")) return false;
  return true;
}

/**
 * Escape a value for safe inclusion in a CSV cell.
 *
 * Mitiga CSV Injection (OWASP): células iniciadas por `=`, `+`, `-`, `@`, TAB
 * ou CR são interpretadas como fórmula pelo Excel/LibreOffice/Sheets. Prefixamos
 * com apóstrofo (`'`) para forçar interpretação como texto. Também escapa aspas
 * duplas e envolve o valor em aspas para preservar separadores.
 *
 * Uso único e obrigatório em TODA exportação CSV do sistema.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';
  let s = String(value);
  // Neutraliza gatilhos de fórmula
  if (/^[=+\-@\t\r]/.test(s)) {
    s = "'" + s;
  }
  // Escapa aspas duplas
  s = s.replace(/"/g, '""');
  return `"${s}"`;
}

