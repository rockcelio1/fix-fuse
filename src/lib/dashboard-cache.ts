/**
 * Cache "fingerprint" do dashboard.
 *
 * O dashboard só dispara um novo render quando o conjunto de tickets/avaliações
 * realmente mudar. O Realtime pode disparar fetchData() por causa de eventos
 * fora de escopo (RLS, joins, updates irrelevantes para a UI). Comparando o
 * fingerprint antes/depois evitamos refetch visual desnecessário.
 */
export type DashTicket = {
  id: string;
  status: string;
  created_at: string;
  ticket_categories?: { name?: string | null } | null;
};

export type DashEvaluation = {
  user_id: string;
  rating: number;
};

export function computeDashboardFingerprint(
  tickets: DashTicket[],
  evaluations: DashEvaluation[],
): string {
  return JSON.stringify({
    t: tickets.map((t) => [t.id, t.status, t.created_at, t.ticket_categories?.name ?? null]),
    e: evaluations.map((e) => [e.user_id, e.rating]),
  });
}

export function shouldSkipDashboardRefetch(
  previousFingerprint: string,
  tickets: DashTicket[],
  evaluations: DashEvaluation[],
): boolean {
  return computeDashboardFingerprint(tickets, evaluations) === previousFingerprint;
}
