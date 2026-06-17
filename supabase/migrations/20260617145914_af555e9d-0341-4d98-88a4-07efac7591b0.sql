CREATE OR REPLACE FUNCTION public.resolve_email_provider(p_context text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN lower(coalesce(p_context, '')) IN (
      'ticket_commented',
      'ticket_created',
      'ticket_updated',
      'ticket_closed',
      'ticket_evaluated',
      'ticket_assigned',
      'ticket_resolved',
      'ticket_reopened',
      'ticket_resolved_pending',
      'ticket_evaluation_created',
      'issue_report_created',
      'admin_notification',
      'technician_notification',
      'requester_notification'
    ) THEN 'resend'
    WHEN lower(coalesce(p_context, '')) IN (
      'auth',
      'signup',
      'recovery',
      'magic_link',
      'magiclink',
      'otp',
      'invite',
      'email_change',
      'reauthentication',
      'confirmacao_cadastro',
      'recuperacao_senha',
      'codigo_confirmacao'
    ) THEN 'lovable_emails'
    ELSE 'lovable_emails'
  END
$$;

GRANT EXECUTE ON FUNCTION public.resolve_email_provider(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_email_provider(text) TO service_role;

CREATE OR REPLACE FUNCTION public.enqueue_email(
    message jsonb,
    queue_name text DEFAULT 'transactional_emails'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_log_id uuid := gen_random_uuid();
    v_to text;
    v_subject text;
    v_context text;
    v_from_email text;
    v_from_name text;
    v_provider text;
    v_user_id uuid;
    v_ticket_id uuid;
    v_result jsonb;
    v_enriched_message jsonb;
    v_sender_domain text := 'notify.chamado.facom.com.br';
    v_resend_from_email text;
    v_resend_from_name text;
    v_metadata jsonb;
    v_html text;
    v_text text;
    v_unsubscribe_token text;
    v_idempotency_key text;
    v_existing_id uuid;
    v_suppressed_reason text;
BEGIN
    v_to := lower(trim(COALESCE(message->>'to', message->>'recipient_email', message->>'email_to')));
    v_subject := COALESCE(NULLIF(message->>'subject', ''), 'FACOM Service Desk');
    v_context := COALESCE(NULLIF(message->>'context', ''), NULLIF(message->>'label', ''), 'general');
    v_provider := public.resolve_email_provider(v_context);
    v_user_id := NULLIF(message->>'related_user_id','')::uuid;
    v_ticket_id := NULLIF(message->>'related_ticket_id','')::uuid;
    v_html := COALESCE(message->>'html', '<div>' || public.escape_html(COALESCE(message->>'text', v_subject)) || '</div>');
    v_text := COALESCE(NULLIF(message->>'text', ''), public.html_to_plain_text(v_html, v_subject));
    v_idempotency_key := NULLIF(message->>'idempotency_key', '');

    SELECT
      max(key_value) FILTER (WHERE key_name = 'resend_from_email'),
      max(key_value) FILTER (WHERE key_name = 'resend_from_name')
    INTO v_resend_from_email, v_resend_from_name
    FROM public.external_settings
    WHERE key_name IN ('resend_from_email', 'resend_from_name');

    IF v_provider = 'resend' THEN
      v_from_email := COALESCE(NULLIF(v_resend_from_email, ''), 'noreply@resend.chamado.facom.com.br');
      v_from_name := COALESCE(NULLIF(v_resend_from_name, ''), 'FACOM Service Desk');
    ELSE
      v_from_email := 'noreply@' || v_sender_domain;
      v_from_name := 'FACOM Service Desk';
    END IF;

    IF v_to IS NULL OR v_to = '' OR v_to !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Destinatário inválido ou não informado');
    END IF;

    IF v_idempotency_key IS NOT NULL THEN
      SELECT id INTO v_existing_id
      FROM public.email_send_logs
      WHERE recipient_email = v_to
        AND status IN ('queued', 'pending', 'sent', 'rate_limited')
        AND (
          metadata->>'idempotency_key' = v_idempotency_key
          OR metadata->'payload'->>'idempotency_key' = v_idempotency_key
          OR metadata->'queue_message'->>'idempotency_key' = v_idempotency_key
        )
        AND created_at > now() - interval '24 hours'
      ORDER BY created_at DESC
      LIMIT 1;

      IF v_existing_id IS NOT NULL THEN
        RETURN jsonb_build_object('success', true, 'status', 'skipped_duplicate', 'log_id', v_existing_id);
      END IF;
    END IF;

    SELECT reason INTO v_suppressed_reason
    FROM public.suppressed_emails
    WHERE lower(email) = v_to
    ORDER BY created_at DESC
    LIMIT 1;

    IF v_suppressed_reason IS NOT NULL THEN
      INSERT INTO public.email_send_logs (
        id, message_id, recipient_email, from_email, email_to, subject, context,
        related_user_id, related_ticket_id, status, template_name, provider, error_message, metadata
      ) VALUES (
        v_log_id, v_log_id::text, v_to, v_from_email, v_to, v_subject, v_context,
        v_user_id, v_ticket_id, 'suppressed', v_context, v_provider, v_suppressed_reason,
        jsonb_build_object(
          'provider', v_provider,
          'from', v_from_name || ' <' || v_from_email || '>',
          'context', v_context,
          'template', v_context,
          'queue_name', queue_name,
          'payload', message,
          'idempotency_key', v_idempotency_key
        )
      );
      RETURN jsonb_build_object('success', true, 'status', 'suppressed', 'log_id', v_log_id);
    END IF;

    v_unsubscribe_token := COALESCE(NULLIF(message->>'unsubscribe_token', ''), public.ensure_email_unsubscribe_token(v_to));

    v_metadata := jsonb_build_object(
        'provider', v_provider,
        'from', v_from_name || ' <' || v_from_email || '>',
        'context', v_context,
        'template', v_context,
        'queue_name', queue_name,
        'payload', message,
        'html', v_html,
        'text', v_text,
        'queued_at', now(),
        'idempotency_key', v_idempotency_key,
        'unsubscribe_token_present', v_unsubscribe_token IS NOT NULL,
        'related_ticket_id', v_ticket_id,
        'related_user_id', v_user_id
    );

    INSERT INTO public.email_send_logs (
        id, message_id, recipient_email, from_email, email_to, subject, context,
        related_user_id, related_ticket_id, status, template_name, provider, metadata
    ) VALUES (
        v_log_id, v_log_id::text, v_to, v_from_email, v_to, v_subject, v_context,
        v_user_id, v_ticket_id, 'queued', v_context, v_provider, v_metadata
    );

    v_enriched_message := message
      || jsonb_build_object(
        'to', v_to,
        'recipient_email', v_to,
        'message_id', v_log_id,
        'idempotency_key', COALESCE(v_idempotency_key, v_log_id::text),
        'purpose', COALESCE(message->>'purpose', 'transactional'),
        'provider', v_provider,
        'from', v_from_name || ' <' || v_from_email || '>',
        'from_email', v_from_email,
        'from_name', v_from_name,
        'sender_domain', CASE WHEN v_provider = 'resend' THEN split_part(v_from_email, '@', 2) ELSE v_sender_domain END,
        'subject', v_subject,
        'html', v_html,
        'text', v_text,
        'unsubscribe_token', v_unsubscribe_token,
        'queued_at', COALESCE(message->>'queued_at', now()::text),
        'label', v_context,
        'context', v_context
      );

    BEGIN
        SELECT pgmq.send(queue_name, v_enriched_message) INTO v_result;
        UPDATE public.email_send_logs
        SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('pgmq_id', v_result, 'queue_message', v_enriched_message)
        WHERE id = v_log_id;
        RETURN jsonb_build_object('success', true, 'status', 'queued', 'log_id', v_log_id, 'provider', v_provider, 'from', v_from_name || ' <' || v_from_email || '>');
    EXCEPTION WHEN OTHERS THEN
        UPDATE public.email_send_logs
        SET status = 'failed', error_message = SQLERRM
        WHERE id = v_log_id;
        RETURN jsonb_build_object('success', false, 'error', SQLERRM, 'log_id', v_log_id, 'provider', v_provider);
    END;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.enqueue_email(jsonb, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_email(jsonb, text) TO service_role;

DO $$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count
  FROM public.email_send_logs
  WHERE context = 'ticket_commented'
    AND provider = 'lovable_emails'
    AND status IN ('Na fila', 'pending', 'queued');

  UPDATE public.email_send_logs
  SET provider = 'resend',
      from_email = 'noreply@resend.chamado.facom.com.br',
      template_name = 'ticket_commented',
      metadata = COALESCE(metadata, '{}'::jsonb)
        || jsonb_build_object(
          'provider', 'resend',
          'from', 'FACOM Service Desk <noreply@resend.chamado.facom.com.br>',
          'context', 'ticket_commented',
          'template', 'ticket_commented',
          'migration', 'CORRECAO_RESEND_TICKET_COMMENTED_PROVIDER',
          'corrected_at', now()
        )
  WHERE context = 'ticket_commented'
    AND provider = 'lovable_emails'
    AND status IN ('Na fila', 'pending', 'queued');

  INSERT INTO public.system_logs (module, event_type, severity, status, description, context)
  VALUES (
    'email',
    'ticket_commented_provider_migration',
    'info',
    'completed',
    'Correção controlada: registros pendentes de ticket_commented migrados para Resend sem apagar dados ou logs.',
    jsonb_build_object(
      'affected_records', v_count,
      'context', 'ticket_commented',
      'from_provider', 'lovable_emails',
      'to_provider', 'resend',
      'from_email', 'noreply@resend.chamado.facom.com.br'
    )
  );
END $$;