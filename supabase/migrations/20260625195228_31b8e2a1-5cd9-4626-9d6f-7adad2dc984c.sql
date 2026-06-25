
CREATE OR REPLACE FUNCTION public.sync_ticket_evaluation_to_ticket()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.tickets
     SET rating = NEW.rating,
         rating_comment = NEW.feedback_text
   WHERE id = NEW.ticket_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_ticket_evaluation_to_ticket ON public.ticket_evaluations;
CREATE TRIGGER trg_sync_ticket_evaluation_to_ticket
AFTER INSERT OR UPDATE OF rating, feedback_text ON public.ticket_evaluations
FOR EACH ROW EXECUTE FUNCTION public.sync_ticket_evaluation_to_ticket();

-- Backfill: aplica em todos os chamados que já têm avaliação salva
UPDATE public.tickets t
   SET rating = e.rating,
       rating_comment = e.feedback_text
  FROM public.ticket_evaluations e
 WHERE e.ticket_id = t.id
   AND (t.rating IS DISTINCT FROM e.rating OR t.rating_comment IS DISTINCT FROM e.feedback_text);
