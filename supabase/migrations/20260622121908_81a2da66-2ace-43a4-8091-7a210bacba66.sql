REVOKE ALL ON FUNCTION public.update_own_requester_profile(text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_own_requester_profile(text, text, text, text, text) TO authenticated;

CREATE INDEX IF NOT EXISTS tickets_ticket_number_idx ON public.tickets(ticket_number);
CREATE INDEX IF NOT EXISTS tickets_title_idx ON public.tickets(title);
CREATE INDEX IF NOT EXISTS tickets_priority_created_idx ON public.tickets(priority, created_at DESC);
CREATE INDEX IF NOT EXISTS tickets_subcategory_created_idx ON public.tickets(subcategory_id, created_at DESC);