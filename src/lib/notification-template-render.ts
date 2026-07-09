import { supabase } from "@/integrations/supabase/client";
import { auditLinks, urlFallbackFor } from "@/lib/notification-link-audit";

/**
 * Lista canônica de variáveis aceitas em templates.
 * Mantém-se sincronizada com AVAILABLE_VARIABLES em admin.notification-templates.tsx.
 */
export const KNOWN_VARIABLES: ReadonlySet<string> = new Set([
  "ticket_id","ticket_number","ticket_title","title","ticket_url","ticket_status",
  "ticket_priority","ticket_urgency","ticket_category","ticket_subcategory",
  "ticket_description","ticket_created_at","ticket_updated_at","ticket_closed_at",
  "sla_due_at","sla_status","user_name","user_email","user_department","user_location",
  "technician_name","tech_name","technician_email","author","comment_text",
  "closure_reason","resolution_text","duration","evaluation_url","rating",
  "system_name","support_email","current_date",
]);

const VAR_RE = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

export function extractVariables(text: string): string[] {
  const set = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = VAR_RE.exec(text || "")) !== null) set.add(m[1]);
  return [...set];
}

export function findUnknownVariables(text: string, declared: string[] = []): string[] {
  const allowed = new Set<string>([...KNOWN_VARIABLES, ...declared]);
  return extractVariables(text).filter((v) => !allowed.has(v));
}

/**
 * Validação simples e segura de HTML. Não usa DOMParser para evitar carregar
 * scripts; verifica balanceamento básico de tags e bloqueia <script>.
 */
export function validateHtml(html: string): { ok: boolean; error?: string } {
  if (!html || !html.trim()) return { ok: false, error: "Corpo do template não pode ficar vazio." };
  if (/<script[\s>]/i.test(html)) return { ok: false, error: "Tags <script> não são permitidas." };
  // Verifica balanceamento de < e >
  const lt = (html.match(/</g) || []).length;
  const gt = (html.match(/>/g) || []).length;
  if (lt !== gt) return { ok: false, error: "HTML inválido: tags abertas/fechadas desbalanceadas." };
  // Tags conhecidas auto-fechadas
  const voidTags = new Set(["br","hr","img","input","meta","link","source","col","area","base","embed","wbr"]);
  const stack: string[] = [];
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*?(\/?)>/g;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(html)) !== null) {
    const raw = m[0];
    const name = m[1].toLowerCase();
    const selfClose = raw.endsWith("/>") || voidTags.has(name);
    if (raw.startsWith("</")) {
      const last = stack.pop();
      if (last !== name) return { ok: false, error: `HTML inválido: fechamento inesperado </${name}>.` };
    } else if (!selfClose) {
      stack.push(name);
    }
  }
  if (stack.length) return { ok: false, error: `HTML inválido: tag <${stack[stack.length - 1]}> não foi fechada.` };
  return { ok: true };
}

/**
 * Render seguro com fallback. Variáveis ausentes são substituídas por string
 * vazia e registradas em notification_template_render_warnings para auditoria.
 */
export async function renderTemplateSafe(opts: {
  templateId?: string | null;
  templateEventKey?: string | null;
  subject: string;
  body: string;
  values: Record<string, string | number | null | undefined>;
  context?: string;
  relatedTicketId?: string | null;
  relatedUserId?: string | null;
}): Promise<{ subject: string; body: string; missing: string[] }> {
  const missing: string[] = [];
  const fallbackApplied: string[] = [];
  const ticketId = opts.values.ticket_id ?? opts.values.ticket_number ?? opts.relatedTicketId ?? null;
  const replace = (input: string) =>
    input.replace(VAR_RE, (_, k) => {
      const v = opts.values[k];
      if (v === undefined || v === null || v === "") {
        // Fallback automático para variáveis de URL — evita links quebrados em produção.
        const fb = urlFallbackFor(k, ticketId as any);
        if (fb) {
          if (!fallbackApplied.includes(k)) fallbackApplied.push(k);
          return fb;
        }
        if (!missing.includes(k)) missing.push(k);
        return "";
      }
      return String(v);
    });
  const subject = replace(opts.subject || "");
  const body = replace(opts.body || "");

  // Auditoria de links pós-render — sinaliza rota inválida antes de enviar.
  const linkAudit = auditLinks(body);
  const brokenLinks = linkAudit.filter((l) => !l.ok);

  if (missing.length || fallbackApplied.length || brokenLinks.length) {
    try {
      await supabase.from("notification_template_render_warnings" as any).insert({
        template_id: opts.templateId ?? null,
        template_event_key: opts.templateEventKey ?? null,
        missing_variables: missing,
        context: opts.context ?? null,
        related_ticket_id: opts.relatedTicketId ?? null,
        related_user_id: opts.relatedUserId ?? null,
        metadata: {
          fallback_applied: fallbackApplied,
          links: linkAudit.map((l) => ({ href: l.href, ok: l.ok, reason: l.reason, label: l.label })),
          broken_links: brokenLinks.length,
        },
      });
    } catch {
      // Nunca bloqueia o envio por falha de log.
    }
  }
  return { subject, body, missing };
}
