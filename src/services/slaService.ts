import { supabase } from "@/integrations/supabase/client";

/**
 * Serviço de SLA — gerenciamento de urgências, expediente e cálculo
 * de prazos em horário comercial.
 *
 * Todas as funções são puras quando possível, para facilitar testes.
 */

export type UrgencyKey = "baixa" | "media" | "alta" | "critica";

export interface UrgencyLevel {
  id: string;
  key: UrgencyKey;
  name: string;
  description: string | null;
  color: string;
  sla_hours: number;
  legend: string | null;
  display_order: number;
  is_active: boolean;
}

export interface BusinessHour {
  day_of_week: number; // 0=Dom .. 6=Sab
  start_time: string | null; // "HH:MM" or "HH:MM:SS"
  end_time: string | null;
  is_active: boolean;
}

export interface SlaSettings {
  id: string;
  ai_classification_enabled: boolean;
  ai_min_confidence: number;
  allow_user_override_ai: boolean;
  high_priority_popup_enabled: boolean;
  recalculate_on_urgency_change: boolean;
  notify_requester_on_admin_change: boolean;
  near_due_threshold_percent: number;
}

export interface AiUrgencySuggestion {
  success: boolean;
  urgency: string | null;
  urgency_key: UrgencyKey | null;
  confidence: number;
  summary: string | null;
  reason: string | null;
  impact_detected: string | null;
  suggested_sla_hours: number | null;
}

// ---------------------------------------------------------------
// Carregamento
// ---------------------------------------------------------------

export async function fetchUrgencyLevels(): Promise<UrgencyLevel[]> {
  const { data, error } = await (supabase as any)
    .from("sla_urgency_levels")
    .select("*")
    .eq("is_active", true)
    .order("display_order", { ascending: true });
  if (error) throw error;
  return (data ?? []) as UrgencyLevel[];
}

export async function fetchAllUrgencyLevels(): Promise<UrgencyLevel[]> {
  const { data, error } = await (supabase as any)
    .from("sla_urgency_levels")
    .select("*")
    .order("display_order", { ascending: true });
  if (error) throw error;
  return (data ?? []) as UrgencyLevel[];
}

export async function fetchBusinessHours(): Promise<BusinessHour[]> {
  const { data, error } = await (supabase as any)
    .from("sla_business_hours")
    .select("*")
    .order("day_of_week", { ascending: true });
  if (error) throw error;
  return (data ?? []) as BusinessHour[];
}

export async function fetchHolidays(): Promise<string[]> {
  const { data, error } = await (supabase as any)
    .from("sla_holidays")
    .select("holiday_date");
  if (error) return [];
  return (data ?? []).map((h: any) => h.holiday_date as string);
}

export async function fetchSlaSettings(): Promise<SlaSettings | null> {
  const { data, error } = await (supabase as any)
    .from("sla_settings")
    .select("*")
    .limit(1)
    .maybeSingle();
  if (error) return null;
  return data as SlaSettings | null;
}

// ---------------------------------------------------------------
// Cálculo de SLA em horário comercial
// ---------------------------------------------------------------

function parseHHMM(value: string | null): { h: number; m: number } | null {
  if (!value) return null;
  const [h, m] = value.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return { h, m };
}

function isHoliday(date: Date, holidays: Set<string>): boolean {
  const iso = date.toISOString().slice(0, 10);
  return holidays.has(iso);
}

function getDayWindow(
  date: Date,
  businessHours: Map<number, BusinessHour>,
  holidays: Set<string>,
): { start: Date; end: Date } | null {
  const dow = date.getDay();
  const bh = businessHours.get(dow);
  if (!bh || !bh.is_active) return null;
  if (isHoliday(date, holidays)) return null;
  const start = parseHHMM(bh.start_time);
  const end = parseHHMM(bh.end_time);
  if (!start || !end) return null;

  const s = new Date(date);
  s.setHours(start.h, start.m, 0, 0);
  const e = new Date(date);
  e.setHours(end.h, end.m, 0, 0);
  return { start: s, end: e };
}

/**
 * Calcula data de vencimento do SLA consumindo apenas horas dentro
 * do expediente. Se aberto fora do expediente, começa no próximo
 * horário útil. Pula sáb/dom/dias inativos e feriados.
 */
export function calculateSlaDueDate(
  startedAt: Date,
  slaHours: number,
  businessHours: BusinessHour[],
  holidays: string[] = [],
): Date {
  const bhMap = new Map<number, BusinessHour>();
  for (const bh of businessHours) bhMap.set(bh.day_of_week, bh);
  const holidaySet = new Set(holidays);

  let remainingMs = slaHours * 60 * 60 * 1000;
  let cursor = new Date(startedAt.getTime());

  // Segurança: limita 365 dias para evitar loop infinito se config
  // de expediente estiver toda desativada.
  let safety = 365;

  while (remainingMs > 0 && safety-- > 0) {
    const win = getDayWindow(cursor, bhMap, holidaySet);

    if (!win) {
      // Sem expediente neste dia, pula para o próximo dia 00:00.
      const next = new Date(cursor);
      next.setDate(next.getDate() + 1);
      next.setHours(0, 0, 0, 0);
      cursor = next;
      continue;
    }

    // Se cursor está antes do início do expediente, avança até lá
    if (cursor.getTime() < win.start.getTime()) {
      cursor = new Date(win.start.getTime());
    }

    // Se cursor já passou do fim do expediente, vai para o próximo dia
    if (cursor.getTime() >= win.end.getTime()) {
      const next = new Date(cursor);
      next.setDate(next.getDate() + 1);
      next.setHours(0, 0, 0, 0);
      cursor = next;
      continue;
    }

    const available = win.end.getTime() - cursor.getTime();
    if (available >= remainingMs) {
      cursor = new Date(cursor.getTime() + remainingMs);
      remainingMs = 0;
    } else {
      remainingMs -= available;
      const next = new Date(win.end.getTime());
      next.setDate(next.getDate() + 1);
      next.setHours(0, 0, 0, 0);
      cursor = next;
    }
  }

  return cursor;
}

/**
 * Status visual baseado em prazo + percentual de proximidade.
 */
export function deriveSlaStatus(
  startedAt: Date | null,
  dueAt: Date | null,
  ticketStatus?: string | null,
  nearDueThreshold = 0.20,
): "dentro_do_prazo" | "proximo_do_vencimento" | "vencido" | "finalizado" | "aguardando" {
  if (ticketStatus && /finaliz|conclu/i.test(ticketStatus)) return "finalizado";
  if (!startedAt || !dueAt) return "aguardando";
  const now = Date.now();
  if (now >= dueAt.getTime()) return "vencido";
  const total = dueAt.getTime() - startedAt.getTime();
  const remaining = dueAt.getTime() - now;
  if (total > 0 && remaining / total <= nearDueThreshold) return "proximo_do_vencimento";
  return "dentro_do_prazo";
}

// ---------------------------------------------------------------
// Classificação por IA via Edge Function
// ---------------------------------------------------------------

export async function classifyUrgencyWithAI(payload: {
  title: string;
  description: string;
  categoryName?: string | null;
  subcategoryName?: string | null;
}): Promise<AiUrgencySuggestion> {
  try {
    const { data, error } = await supabase.functions.invoke("sla-classify-urgency", {
      body: payload,
    });
    if (error) throw error;
    return data as AiUrgencySuggestion;
  } catch (err) {
    return {
      success: false,
      urgency: null,
      urgency_key: null,
      confidence: 0,
      summary: null,
      reason: "Falha ao consultar IA",
      impact_detected: null,
      suggested_sla_hours: null,
    };
  }
}

// ---------------------------------------------------------------
// Auditoria
// ---------------------------------------------------------------

export async function logSlaEvent(payload: {
  ticket_id?: string | null;
  user_id?: string | null;
  admin_user_id?: string | null;
  event: string;
  old_urgency?: string | null;
  new_urgency?: string | null;
  old_due_at?: string | null;
  new_due_at?: string | null;
  source?: string | null;
  ai_confidence?: number | null;
  reason?: string | null;
  metadata?: Record<string, unknown> | null;
}): Promise<void> {
  try {
    await (supabase as any).from("sla_audit_logs").insert(payload);
  } catch {
    // não bloquear fluxo do usuário
  }
}
