-- Ensure we only have one evaluation per ticket
CREATE UNIQUE INDEX IF NOT EXISTS idx_ticket_evaluations_ticket_id ON public.ticket_evaluations(ticket_id);

-- Function to check for unrated tickets
CREATE OR REPLACE FUNCTION public.check_unrated_tickets()
RETURNS TRIGGER AS $$
BEGIN
  -- Check if the user is a technician or admin - they can always create tickets
  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
    AND (job_title = 'tecnico' OR job_title = 'administrador')
  ) THEN
    RETURN NEW;
  END IF;

  -- Check for unrated tickets for regular users
  IF EXISTS (
    SELECT 1 FROM public.tickets t
    LEFT JOIN public.ticket_evaluations e ON t.id = e.ticket_id
    WHERE t.user_id = auth.uid()
    AND t.status IN ('resolvido', 'fechado')
    AND e.id IS NULL
  ) THEN
    RAISE EXCEPTION 'Você possui um chamado pendente de avaliação. Por favor, avalie o chamado anterior antes de abrir um novo.';
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to enforce the check before inserting a new ticket
DROP TRIGGER IF EXISTS ensure_unrated_tickets_check ON public.tickets;
CREATE TRIGGER ensure_unrated_tickets_check
BEFORE INSERT ON public.tickets
FOR EACH ROW
EXECUTE FUNCTION public.check_unrated_tickets();
