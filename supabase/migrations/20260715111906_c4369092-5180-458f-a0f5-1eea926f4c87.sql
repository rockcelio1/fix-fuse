
ALTER TABLE public.ticket_comments REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'ticket_comments'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.ticket_comments';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.set_ticket_first_response_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_requester UUID;
  v_current   TIMESTAMPTZ;
BEGIN
  SELECT user_id, first_response_at INTO v_requester, v_current
    FROM public.tickets WHERE id = NEW.ticket_id;

  IF v_current IS NULL AND NEW.author_id IS DISTINCT FROM v_requester THEN
    UPDATE public.tickets
       SET first_response_at = COALESCE(NEW.created_at, now()),
           updated_at = now()
     WHERE id = NEW.ticket_id AND first_response_at IS NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ticket_comments_first_response ON public.ticket_comments;
CREATE TRIGGER trg_ticket_comments_first_response
AFTER INSERT ON public.ticket_comments
FOR EACH ROW EXECUTE FUNCTION public.set_ticket_first_response_at();

UPDATE public.tickets t
   SET first_response_at = sub.first_reply_at
  FROM (
    SELECT c.ticket_id, MIN(c.created_at) AS first_reply_at
      FROM public.ticket_comments c
      JOIN public.tickets t2 ON t2.id = c.ticket_id
     WHERE c.author_id IS DISTINCT FROM t2.user_id
     GROUP BY c.ticket_id
  ) sub
 WHERE t.id = sub.ticket_id
   AND t.first_response_at IS NULL;
