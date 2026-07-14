/**
 * Serviço de acesso a chamados (tickets).
 *
 * Toda interação com `supabase.from("tickets")` deve passar por aqui para:
 *  - eliminar duplicação espalhada pelos hooks/rotas
 *  - padronizar tratamento de erros via `AppError` / `Result`
 *  - facilitar testes futuros (mock de uma única superfície)
 */

import { supabase } from "@/integrations/supabase/client";
import { run, runOrThrow } from "@/services/_base";
import type { Database } from "@/integrations/supabase/types";
import type { Result } from "@/lib/types";

export type Ticket = Database["public"]["Tables"]["tickets"]["Row"];
export type TicketInsert = Database["public"]["Tables"]["tickets"]["Insert"];
export type TicketUpdate = Database["public"]["Tables"]["tickets"]["Update"];

/**
 * SEC-010 — Allowlist de colunas permitidas em updates de tickets.
 * Bloqueia mass-assignment de campos sensíveis (user_id, ticket_number, ratings
 * externos, timestamps de auditoria) mesmo que a RLS não os cubra explicitamente.
 * Regras de negócio adicionais (ex.: "só técnico muda status") permanecem no
 * banco (RLS/trigger).
 */
const TICKET_UPDATE_ALLOWED_COLUMNS: ReadonlyArray<keyof TicketUpdate> = [
  "title",
  "description",
  "status",
  "priority",
  "urgency",
  "category_id",
  "subcategory_id",
  "assigned_to",
  "solution",
  "resolved_at",
  "closed_at",
  "rating",
  "rating_comment",
  "sla_due_at",
  "updated_at",
  "closed_no_response" as any,
  "no_response_justification" as any,
];

const TICKET_UPDATE_ALLOWED_SET = new Set<string>(TICKET_UPDATE_ALLOWED_COLUMNS as string[]);

export function guardTicketUpdate(patch: TicketUpdate): TicketUpdate {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (TICKET_UPDATE_ALLOWED_SET.has(key)) clean[key] = value;
  }
  return clean as TicketUpdate;
}

export interface ListTicketsParams {
  userId?: string;
  assignedTo?: string;
  status?: Ticket["status"] | Array<Ticket["status"]>;
  limit?: number;
}

export const ticketsService = {
  async list(params: ListTicketsParams = {}): Promise<Result<Ticket[]>> {
    let q = supabase.from("tickets").select("*").order("created_at", { ascending: false });
    if (params.userId) q = q.eq("user_id", params.userId);
    if (params.assignedTo) q = q.eq("assigned_to", params.assignedTo);
    if (params.status) {
      q = Array.isArray(params.status) ? q.in("status", params.status) : q.eq("status", params.status);
    }
    if (params.limit) q = q.limit(params.limit);
    return run<Ticket[]>(q as any, "tickets.list");
  },

  async getById(id: string): Promise<Result<Ticket | null>> {
    return run<Ticket | null>(
      supabase.from("tickets").select("*").eq("id", id).maybeSingle() as any,
      "tickets.getById",
    );
  },

  async getByNumber(ticketNumber: string): Promise<Result<Ticket | null>> {
    return run<Ticket | null>(
      supabase.from("tickets").select("*").eq("ticket_number", ticketNumber).maybeSingle() as any,
      "tickets.getByNumber",
    );
  },

  async create(payload: TicketInsert): Promise<Ticket> {
    return runOrThrow<Ticket>(
      supabase.from("tickets").insert(payload).select().single() as any,
      "tickets.create",
    );
  },

  async update(id: string, patch: TicketUpdate): Promise<Ticket> {
    const safePatch = guardTicketUpdate(patch);
    return runOrThrow<Ticket>(
      supabase.from("tickets").update(safePatch).eq("id", id).select().single() as any,
      "tickets.update",
    );
  },

  async assign(id: string, assignedTo: string | null): Promise<Ticket> {
    return ticketsService.update(id, { assigned_to: assignedTo });
  },

  async changeStatus(id: string, status: Ticket["status"]): Promise<Ticket> {
    return ticketsService.update(id, { status });
  },
};
