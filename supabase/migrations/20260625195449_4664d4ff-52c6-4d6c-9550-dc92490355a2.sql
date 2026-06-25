
-- 1. Trigger tolerante a falhas + log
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
EXCEPTION WHEN OTHERS THEN
  BEGIN
    INSERT INTO public.system_audit_logs (user_id, action, entity_type, entity_id, details)
    VALUES (
      NEW.user_id,
      'ticket_evaluation_sync_failed',
      'ticket_evaluation',
      NEW.ticket_id::text,
      jsonb_build_object('error', SQLERRM, 'rating', NEW.rating)
    );
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NEW;
END;
$$;

-- 2. Recomputar/repropagar avaliações (admin)
CREATE OR REPLACE FUNCTION public.recompute_ticket_evaluations()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated int;
BEGIN
  IF NOT public.has_role(auth.uid(), 'administrador'::app_role) THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  WITH upd AS (
    UPDATE public.tickets t
       SET rating = e.rating,
           rating_comment = e.feedback_text
      FROM public.ticket_evaluations e
     WHERE e.ticket_id = t.id
       AND (t.rating IS DISTINCT FROM e.rating OR t.rating_comment IS DISTINCT FROM e.feedback_text)
    RETURNING 1
  )
  SELECT count(*) INTO v_updated FROM upd;

  INSERT INTO public.system_audit_logs (user_id, action, entity_type, details)
  VALUES (auth.uid(), 'ticket_evaluations_recomputed', 'ticket_evaluation',
          jsonb_build_object('updated', v_updated));

  RETURN jsonb_build_object('updated', v_updated, 'at', now());
END;
$$;

REVOKE ALL ON FUNCTION public.recompute_ticket_evaluations() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recompute_ticket_evaluations() TO authenticated;

-- 3. Listar falhas recentes (admin/staff)
CREATE OR REPLACE FUNCTION public.get_evaluation_sync_failures(_limit int DEFAULT 20)
RETURNS TABLE (id uuid, ticket_id text, user_id uuid, error text, created_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT l.id, l.entity_id, l.user_id, (l.details->>'error'), l.created_at
    FROM public.system_audit_logs l
   WHERE l.action = 'ticket_evaluation_sync_failed'
     AND (public.has_role(auth.uid(), 'administrador'::app_role)
          OR public.has_role(auth.uid(), 'tecnico'::app_role)
          OR public.has_role(auth.uid(), 'coordenador'::app_role))
   ORDER BY l.created_at DESC
   LIMIT _limit;
$$;

REVOKE ALL ON FUNCTION public.get_evaluation_sync_failures(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_evaluation_sync_failures(int) TO authenticated;
