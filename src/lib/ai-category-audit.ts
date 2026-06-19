import { supabase } from "@/integrations/supabase/client";

export type AiCatAuditEvent =
  | "suggested"
  | "accepted"
  | "denied"
  | "applied"
  | "auto_fixed"
  | "mismatch_shown";

export interface AiCatAuditPayload {
  event: AiCatAuditEvent;
  userId: string | null | undefined;
  titlePreview?: string;
  suggestedCategoryId?: string | null;
  suggestedCategoryName?: string | null;
  suggestedSubcategoryId?: string | null;
  suggestedSubcategoryName?: string | null;
  chosenCategoryId?: string | null;
  chosenSubcategoryId?: string | null;
  confidence?: number | null;
  elapsedMs?: number | null;
  metadata?: Record<string, unknown>;
}

/**
 * Registra eventos de sugestão de categoria pela IA na tabela de auditoria.
 * Não bloqueia a UI: falhas são apenas logadas no console.
 */
export async function logAiCategoryEvent(p: AiCatAuditPayload) {
  if (!p.userId) return;
  try {
    await supabase.from("ai_category_suggestion_logs").insert({
      user_id: p.userId,
      event: p.event,
      title_preview: p.titlePreview?.slice(0, 200) ?? null,
      suggested_category_id: p.suggestedCategoryId ?? null,
      suggested_category_name: p.suggestedCategoryName ?? null,
      suggested_subcategory_id: p.suggestedSubcategoryId ?? null,
      suggested_subcategory_name: p.suggestedSubcategoryName ?? null,
      chosen_category_id: p.chosenCategoryId ?? null,
      chosen_subcategory_id: p.chosenSubcategoryId ?? null,
      confidence: p.confidence ?? null,
      elapsed_ms: p.elapsedMs ?? null,
      metadata: (p.metadata ?? {}) as any,
    });
  } catch (err) {
    console.warn("[ai-category-audit] failed to log", err);
  }
}
