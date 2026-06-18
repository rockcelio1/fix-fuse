
-- ============================================================
-- ETAPA 1: Backend seguro para fechamento de chamados
-- ============================================================

-- 1. Colunas extras em tickets para registrar fechamento
ALTER TABLE public.tickets
  ADD COLUMN IF NOT EXISTS closure_reason TEXT,
  ADD COLUMN IF NOT EXISTS closed_by UUID;

-- 2. Tabela de auditoria de tentativas de fechamento
CREATE TABLE IF NOT EXISTS public.tickets_close_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL,
  actor_id UUID,
  actor_email TEXT,
  attempted_status TEXT NOT NULL,
  previous_status TEXT,
  result TEXT NOT NULL CHECK (result IN ('allowed','denied')),
  reason TEXT,
  justification TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.tickets_close_audit TO authenticated;
GRANT ALL ON public.tickets_close_audit TO service_role;

ALTER TABLE public.tickets_close_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "close audit admins read" ON public.tickets_close_audit;
CREATE POLICY "close audit admins read"
  ON public.tickets_close_audit
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR public.current_user_has_any_role(ARRAY['coordenador'::app_role])
  );

CREATE INDEX IF NOT EXISTS idx_tickets_close_audit_ticket
  ON public.tickets_close_audit (ticket_id, created_at DESC);

-- 3. Função que decide se um usuário pode fechar um chamado
CREATE OR REPLACE FUNCTION public.can_close_ticket(_user_id UUID, _ticket_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_ticket public.tickets%ROWTYPE;
BEGIN
  IF _user_id IS NULL OR _ticket_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Admin e coordenador sempre podem
  IF public.is_admin(_user_id) THEN
    RETURN TRUE;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = 'coordenador'::app_role
  ) THEN
    RETURN TRUE;
  END IF;

  SELECT * INTO v_ticket FROM public.tickets WHERE id = _ticket_id;
  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  -- Técnico atribuído ou coordenador do grupo do chamado
  IF EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = 'tecnico'::app_role
  ) THEN
    IF v_ticket.assigned_to = _user_id THEN
      RETURN TRUE;
    END IF;

    IF v_ticket.group_id IS NOT NULL
       AND public.user_coordinates_group(_user_id, v_ticket.group_id) THEN
      RETURN TRUE;
    END IF;
  END IF;

  RETURN FALSE;
END;
$$;

-- 4. Trigger que valida transição para 'fechado' e registra auditoria
CREATE OR REPLACE FUNCTION public.enforce_ticket_close()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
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

  -- service_role bypass (jobs internos)
  IF auth.role() = 'service_role'
     OR current_setting('request.jwt.claim.role', true) = 'service_role' THEN
    v_is_service := TRUE;
  END IF;

  SELECT email INTO v_email FROM public.profiles WHERE id = v_actor;

  -- Sem ator e sem service_role => nega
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

  -- Verifica permissão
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

  -- Exige justificativa (closure_reason) com pelo menos 10 caracteres úteis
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

  -- OK: carimba metadados
  NEW.closed_at := COALESCE(NEW.closed_at, now());
  NEW.closed_by := COALESCE(NEW.closed_by, v_actor);

  INSERT INTO public.tickets_close_audit (
    ticket_id, actor_id, actor_email, attempted_status, previous_status,
    result, reason, justification, metadata
  ) VALUES (
    NEW.id, v_actor, v_email, NEW.status::text, OLD.status::text,
    'allowed', 'authorized_close', NEW.closure_reason,
    jsonb_build_object('service_role', v_is_service)
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_ticket_close ON public.tickets;
CREATE TRIGGER trg_enforce_ticket_close
  BEFORE UPDATE OF status, closure_reason ON public.tickets
  FOR EACH ROW
  WHEN (NEW.status::text = 'fechado')
  EXECUTE FUNCTION public.enforce_ticket_close();
