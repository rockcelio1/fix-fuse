DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='ticket_history'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.ticket_history;
  END IF;
END $$;
ALTER TABLE public.ticket_history REPLICA IDENTITY FULL;