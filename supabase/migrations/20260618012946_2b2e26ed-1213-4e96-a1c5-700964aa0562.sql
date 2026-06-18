DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='ticket_evaluations') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.ticket_evaluations;
  END IF;
END $$;
ALTER TABLE public.tickets REPLICA IDENTITY FULL;
ALTER TABLE public.ticket_evaluations REPLICA IDENTITY FULL;