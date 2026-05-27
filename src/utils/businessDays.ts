import { differenceInBusinessDays, parseISO } from "date-fns";

export function canReopenTicket(resolvedAt: string | null | undefined): boolean {
  if (!resolvedAt) return true;
  
  const now = new Date();
  const resolvedDate = typeof resolvedAt === 'string' ? parseISO(resolvedAt) : resolvedAt;
  
  const diff = differenceInBusinessDays(now, resolvedDate);
  
  return diff <= 5;
}
