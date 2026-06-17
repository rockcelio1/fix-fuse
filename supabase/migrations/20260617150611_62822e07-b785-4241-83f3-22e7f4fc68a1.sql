DO $$
DECLARE
  v_count integer;
BEGIN
  WITH sent_resend AS (
    SELECT DISTINCT message_id
    FROM public.email_send_log
    WHERE status = 'sent'
      AND metadata->>'provider' = 'resend'
      AND (template_name = 'ticket_commented' OR metadata->>'context' = 'ticket_commented')
  ), updated AS (
    UPDATE public.email_send_logs l
    SET status = 'sent',
        provider = 'resend',
        from_email = 'noreply@resend.chamado.facom.com.br',
        sent_at = COALESCE(l.sent_at, now()),
        error_message = NULL,
        metadata = COALESCE(l.metadata, '{}'::jsonb) || jsonb_build_object(
          'provider', 'resend',
          'from', 'FACOM Service Desk <noreply@resend.chamado.facom.com.br>',
          'context', 'ticket_commented',
          'template', 'ticket_commented',
          'status_synced_from_worker_log', true,
          'status_synced_at', now()
        )
    FROM sent_resend s
    WHERE l.message_id = s.message_id
      AND l.context = 'ticket_commented'
      AND l.status IN ('Na fila', 'pending', 'queued')
    RETURNING l.id
  )
  SELECT count(*) INTO v_count FROM updated;

  INSERT INTO public.system_logs (module, event_type, severity, status, description, context)
  VALUES (
    'email',
    'ticket_commented_resend_status_sync',
    'info',
    'completed',
    'Sincronização controlada: logs administrativos de ticket_commented já enviados pelo Resend foram marcados como enviados.',
    jsonb_build_object('affected_records', v_count, 'context', 'ticket_commented', 'provider', 'resend')
  );
END $$;