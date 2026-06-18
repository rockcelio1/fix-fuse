/**
 * Padrão de chaves de cache (TanStack Query / cache manual).
 *
 * Regra: ao alterar uma entidade, invalidar somente as chaves afetadas.
 * NUNCA usar `queryClient.invalidateQueries()` sem filtro — isso recarrega
 * tudo e quebra o princípio de atualização parcial.
 *
 * Exemplos de uso:
 *
 *   // Após criar um comentário:
 *   queryClient.invalidateQueries({ queryKey: qk.tickets.comments(ticketId) });
 *   queryClient.invalidateQueries({ queryKey: qk.tickets.detail(ticketId) });
 *
 *   // NÃO faça:
 *   queryClient.invalidateQueries(); // ❌ invalida tudo
 */

export const qk = {
  tickets: {
    all: ["tickets"] as const,
    list: (filters: Record<string, unknown> = {}) => ["tickets", "list", filters] as const,
    detail: (ticketId: string) => ["tickets", "detail", ticketId] as const,
    comments: (ticketId: string) => ["tickets", "comments", ticketId] as const,
    history: (ticketId: string) => ["tickets", "history", ticketId] as const,
    attachments: (ticketId: string) => ["tickets", "attachments", ticketId] as const,
    evaluations: (userId: string) => ["tickets", "evaluations", userId] as const,
  },
  requester: {
    profile: (userId: string) => ["requester", "profile", userId] as const,
  },
  email: {
    logs: (filters: Record<string, unknown> = {}) => ["email", "logs", filters] as const,
  },
  notifications: {
    list: (userId: string) => ["notifications", userId] as const,
    unreadCount: (userId: string) => ["notifications", "unread-count", userId] as const,
  },
  dashboard: {
    summary: (filters: Record<string, unknown> = {}) => ["dashboard", "summary", filters] as const,
  },
  audit: {
    logs: (filters: Record<string, unknown> = {}) => ["audit", "logs", filters] as const,
  },
} as const;
