
-- 1) Recipients: always include admins
CREATE OR REPLACE FUNCTION public.get_ticket_notification_recipients(
  p_ticket_id uuid,
  p_actor_id uuid DEFAULT NULL::uuid,
  p_include_actor boolean DEFAULT false
)
RETURNS TABLE(user_id uuid, email text, full_name text, recipient_role text, reason text)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH ticket AS (
    SELECT id, user_id, opened_by_id, assigned_to
    FROM public.tickets
    WHERE id = p_ticket_id
  ), candidates AS (
    SELECT t.user_id, 1 AS priority, 'criador' AS reason FROM ticket t WHERE t.user_id IS NOT NULL
    UNION ALL
    SELECT t.opened_by_id, 2, 'abriu_o_chamado' FROM ticket t WHERE t.opened_by_id IS NOT NULL
    UNION ALL
    SELECT t.assigned_to, 3, 'tecnico_atribuido' FROM ticket t WHERE t.assigned_to IS NOT NULL
    UNION ALL
    SELECT DISTINCT c.author_id, 4, 'respondeu' FROM public.ticket_comments c WHERE c.ticket_id = p_ticket_id
    UNION ALL
    SELECT DISTINCT e.user_id, 5, 'avaliou' FROM public.ticket_evaluations e WHERE e.ticket_id = p_ticket_id
    UNION ALL
    -- Administradores SEMPRE são notificados (independentemente de haver técnico atribuído)
    SELECT p.id, 6, 'administrador' FROM public.profiles p
    WHERE p.is_active = true AND p.role = 'administrador'
  ), ranked AS (
    SELECT DISTINCT ON (lower(p.email))
      p.id AS user_id,
      lower(trim(p.email)) AS email,
      p.full_name,
      p.role AS recipient_role,
      c.reason,
      c.priority
    FROM candidates c
    JOIN public.profiles p ON p.id = c.user_id
    WHERE p.is_active = true
      AND p.email IS NOT NULL
      AND trim(p.email) <> ''
      AND (p_include_actor OR p_actor_id IS NULL OR p.id IS DISTINCT FROM p_actor_id)
    ORDER BY lower(p.email), c.priority
  )
  SELECT r.user_id, r.email, r.full_name, r.recipient_role, r.reason
  FROM ranked r
  ORDER BY r.priority, r.full_name NULLS LAST, r.email;
$function$;

-- 2) Log evaluation into ticket_history
CREATE OR REPLACE FUNCTION public.log_ticket_evaluation_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.ticket_history (ticket_id, actor_id, action, details)
  VALUES (
    NEW.ticket_id,
    NEW.user_id,
    CASE WHEN TG_OP = 'INSERT' THEN 'avaliacao_registrada' ELSE 'avaliacao_atualizada' END,
    jsonb_build_object(
      'rating', NEW.rating,
      'classification', NEW.classification,
      'is_resolved', NEW.is_resolved,
      'feedback_text', NEW.feedback_text,
      'pending_reason', NEW.pending_reason
    )
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_ticket_evaluation_history ON public.ticket_evaluations;
CREATE TRIGGER tr_ticket_evaluation_history
AFTER INSERT OR UPDATE ON public.ticket_evaluations
FOR EACH ROW EXECUTE FUNCTION public.log_ticket_evaluation_history();
