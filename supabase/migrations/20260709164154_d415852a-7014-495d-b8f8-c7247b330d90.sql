CREATE OR REPLACE FUNCTION public.enforce_ticket_close()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_actor UUID := auth.uid();
  v_email TEXT;
  v_is_close BOOLEAN;
  v_is_service BOOLEAN := FALSE;
BEGIN
  v_is_close := (NEW.status::text = 'fechado' AND OLD.status::text IS DISTINCT FROM 'fechado');

  IF NOT v_is_close THEN
    RETURN NEW;
  END IF;

  IF auth.role() = 'service_role'
     OR current_setting('request.jwt.claim.role', true) = 'service_role' THEN
    v_is_service := TRUE;
  END IF;

  SELECT email INTO v_email FROM public.profiles WHERE id = v_actor;

  -- Regra de "fechamento único": não permitir fechar chamado que já saiu de aberto
  -- (resolvido/cancelado). service_role também é bloqueado — sistema deve reabrir antes.
  IF OLD.status::text IN ('resolvido', 'cancelado') THEN
    INSERT INTO public.tickets_close_audit (
      ticket_id, actor_id, actor_email, attempted_status, previous_status,
      result, reason
    ) VALUES (
      NEW.id, v_actor, v_email, NEW.status::text, OLD.status::text,
      'denied', 'already_final'
    );
    RAISE EXCEPTION 'ticket_close_already_final: chamado % já está % e só pode ser fechado uma vez (reabra antes de tentar novamente)',
      NEW.id, OLD.status
      USING ERRCODE = '22023';
  END IF;

  IF v_actor IS NULL AND NOT v_is_service THEN
    INSERT INTO public.tickets_close_audit (
      ticket_id, actor_id, actor_email, attempted_status, previous_status,
      result, reason
    ) VALUES (
      NEW.id, NULL, NULL, NEW.status::text, OLD.status::text,
      'denied', 'no_authenticated_user'
    );
    RAISE EXCEPTION 'unauthorized_ticket_close: usuário não autenticado'
      USING ERRCODE = '42501';
  END IF;

  IF NOT v_is_service AND NOT public.can_close_ticket(v_actor, NEW.id) THEN
    INSERT INTO public.tickets_close_audit (
      ticket_id, actor_id, actor_email, attempted_status, previous_status,
      result, reason
    ) VALUES (
      NEW.id, v_actor, v_email, NEW.status::text, OLD.status::text,
      'denied', 'role_not_allowed'
    );
    RAISE EXCEPTION 'unauthorized_ticket_close: perfil sem permissão para fechar chamado'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.closure_reason IS NULL OR length(btrim(NEW.closure_reason)) < 10 THEN
    INSERT INTO public.tickets_close_audit (
      ticket_id, actor_id, actor_email, attempted_status, previous_status,
      result, reason, justification
    ) VALUES (
      NEW.id, v_actor, v_email, NEW.status::text, OLD.status::text,
      'denied', 'missing_justification', NEW.closure_reason
    );
    RAISE EXCEPTION 'ticket_close_missing_justification: informe a justificativa do fechamento (mínimo 10 caracteres)'
      USING ERRCODE = '22023';
  END IF;

  -- OK: carimba metadados e registra auditoria de sucesso
  NEW.closed_at := COALESCE(NEW.closed_at, now());
  NEW.closed_by := COALESCE(NEW.closed_by, v_actor);

  INSERT INTO public.tickets_close_audit (
    ticket_id, actor_id, actor_email, attempted_status, previous_status,
    result, reason, justification
  ) VALUES (
    NEW.id, v_actor, v_email, NEW.status::text, OLD.status::text,
    'allowed', 'ok', NEW.closure_reason
  );

  RETURN NEW;
END;
$function$;