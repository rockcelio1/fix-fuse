
-- 1. Audit table for email provider changes & manual actions
CREATE TABLE IF NOT EXISTS public.email_provider_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action_type text NOT NULL,
  scope text NOT NULL DEFAULT 'function',
  rule_id uuid REFERENCES public.email_routing_rules(id) ON DELETE SET NULL,
  context text,
  function_name text,
  old_provider text,
  new_provider text,
  provider_effective text,
  old_enabled boolean,
  new_enabled boolean,
  status text NOT NULL DEFAULT 'success',
  error_message text,
  actor_user_id uuid,
  actor_email text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.email_provider_audit_logs TO authenticated;
GRANT ALL ON public.email_provider_audit_logs TO service_role;

ALTER TABLE public.email_provider_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "audit_admins_select" ON public.email_provider_audit_logs;
CREATE POLICY "audit_admins_select" ON public.email_provider_audit_logs
  FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "audit_admins_insert" ON public.email_provider_audit_logs;
CREATE POLICY "audit_admins_insert" ON public.email_provider_audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_email_provider_audit_created
  ON public.email_provider_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_provider_audit_context
  ON public.email_provider_audit_logs (context, created_at DESC);

-- 2. Trigger to audit routing rule changes
CREATE OR REPLACE FUNCTION public.trg_audit_email_routing_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_email text;
BEGIN
  SELECT email INTO v_email FROM public.profiles WHERE id = v_actor;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.provider_configured IS DISTINCT FROM OLD.provider_configured
       OR NEW.enabled IS DISTINCT FROM OLD.enabled THEN
      INSERT INTO public.email_provider_audit_logs (
        action_type, scope, rule_id, context, function_name,
        old_provider, new_provider, provider_effective,
        old_enabled, new_enabled,
        actor_user_id, actor_email
      ) VALUES (
        CASE WHEN NEW.provider_configured IS DISTINCT FROM OLD.provider_configured
             THEN 'provider_changed' ELSE 'enabled_toggled' END,
        CASE WHEN NEW.context = 'global' THEN 'global' ELSE 'function' END,
        NEW.id, NEW.context, NEW.function_name,
        OLD.provider_configured, NEW.provider_configured,
        public.resolve_email_provider(NEW.context),
        OLD.enabled, NEW.enabled,
        v_actor, v_email
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_email_routing_rules_changes ON public.email_routing_rules;
CREATE TRIGGER audit_email_routing_rules_changes
AFTER UPDATE ON public.email_routing_rules
FOR EACH ROW EXECUTE FUNCTION public.trg_audit_email_routing_rules();

-- 3. RPC to reprocess failed emails for a given function/context (idempotent)
CREATE OR REPLACE FUNCTION public.reprocess_email_failures_for_function(p_context text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_email text;
  v_rec record;
  v_requeued int := 0;
  v_skipped int := 0;
  v_failed int := 0;
  v_payload jsonb;
  v_idem text;
  v_already_sent uuid;
  v_result jsonb;
BEGIN
  IF NOT public.is_admin(v_actor) THEN
    RAISE EXCEPTION 'Apenas administradores podem reprocessar.';
  END IF;
  SELECT email INTO v_email FROM public.profiles WHERE id = v_actor;

  FOR v_rec IN
    SELECT id, recipient_email, subject, metadata
    FROM public.email_send_logs
    WHERE context = p_context
      AND status = 'failed'
      AND created_at > now() - interval '7 days'
    ORDER BY created_at DESC
    LIMIT 200
  LOOP
    v_payload := COALESCE(v_rec.metadata->'payload', '{}'::jsonb);
    v_idem := COALESCE(
      v_payload->>'idempotency_key',
      v_rec.metadata->>'idempotency_key',
      'reprocess:' || v_rec.id::text
    );

    -- Idempotência: já existe envio bem-sucedido com mesma idempotency_key?
    SELECT id INTO v_already_sent
    FROM public.email_send_logs
    WHERE recipient_email = v_rec.recipient_email
      AND status = 'sent'
      AND (
        metadata->>'idempotency_key' = v_idem
        OR metadata->'payload'->>'idempotency_key' = v_idem
        OR metadata->'queue_message'->>'idempotency_key' = v_idem
      )
    LIMIT 1;

    IF v_already_sent IS NOT NULL THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    BEGIN
      v_result := public.enqueue_email(
        v_payload
          || jsonb_build_object(
            'idempotency_key', v_idem,
            'reprocessed_from_log_id', v_rec.id,
            'reprocessed_by', v_actor
          ),
        'transactional_emails'
      );
      IF COALESCE((v_result->>'success')::boolean, false) THEN
        v_requeued := v_requeued + 1;
      ELSE
        v_failed := v_failed + 1;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_failed := v_failed + 1;
    END;
  END LOOP;

  INSERT INTO public.email_provider_audit_logs (
    action_type, scope, context, function_name,
    provider_effective, status, actor_user_id, actor_email, metadata
  ) VALUES (
    'reprocess_failures', 'function', p_context, p_context,
    public.resolve_email_provider(p_context), 'success',
    v_actor, v_email,
    jsonb_build_object('requeued', v_requeued, 'skipped_duplicate', v_skipped, 'failed', v_failed)
  );

  RETURN jsonb_build_object(
    'context', p_context,
    'requeued', v_requeued,
    'skipped_duplicate', v_skipped,
    'failed', v_failed
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.reprocess_email_failures_for_function(text) TO authenticated;

-- 4. RPC to log a manual test action (called from frontend)
CREATE OR REPLACE FUNCTION public.log_email_provider_audit(
  p_action_type text,
  p_context text,
  p_function_name text,
  p_provider_effective text,
  p_status text DEFAULT 'success',
  p_error_message text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_email text;
  v_id uuid;
BEGIN
  IF NOT public.is_admin(v_actor) THEN
    RAISE EXCEPTION 'Apenas administradores podem registrar auditoria.';
  END IF;
  SELECT email INTO v_email FROM public.profiles WHERE id = v_actor;

  INSERT INTO public.email_provider_audit_logs (
    action_type, scope, context, function_name, provider_effective,
    status, error_message, actor_user_id, actor_email, metadata
  ) VALUES (
    p_action_type, 'function', p_context, p_function_name, p_provider_effective,
    p_status, p_error_message, v_actor, v_email, COALESCE(p_metadata, '{}'::jsonb)
  ) RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.log_email_provider_audit(text,text,text,text,text,text,jsonb) TO authenticated;
