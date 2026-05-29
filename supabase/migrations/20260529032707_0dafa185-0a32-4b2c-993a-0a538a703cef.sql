
-- Backfill recipient_email from email_to where missing
UPDATE public.email_send_logs
SET recipient_email = email_to
WHERE recipient_email IS NULL AND email_to IS NOT NULL;

-- Backfill from related_user_id via profiles
UPDATE public.email_send_logs l
SET recipient_email = p.email,
    email_to = COALESCE(l.email_to, p.email)
FROM public.profiles p
WHERE l.recipient_email IS NULL
  AND l.related_user_id = p.id
  AND p.email IS NOT NULL;

-- For any remaining nulls, use a placeholder so the NOT NULL constraint doesn't break legacy rows
UPDATE public.email_send_logs
SET recipient_email = 'unknown@unknown.local'
WHERE recipient_email IS NULL;

-- Trigger to keep recipient_email and email_to in sync on INSERT/UPDATE
CREATE OR REPLACE FUNCTION public.sync_email_log_recipient()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.recipient_email IS NULL AND NEW.email_to IS NOT NULL THEN
    NEW.recipient_email := NEW.email_to;
  END IF;
  IF NEW.email_to IS NULL AND NEW.recipient_email IS NOT NULL THEN
    NEW.email_to := NEW.recipient_email;
  END IF;
  IF NEW.recipient_email IS NULL THEN
    RAISE EXCEPTION 'recipient_email é obrigatório para registrar envio de e-mail.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_email_log_recipient ON public.email_send_logs;
CREATE TRIGGER trg_sync_email_log_recipient
BEFORE INSERT OR UPDATE ON public.email_send_logs
FOR EACH ROW EXECUTE FUNCTION public.sync_email_log_recipient();

-- Update enqueue_email to always populate recipient_email
CREATE OR REPLACE FUNCTION public.enqueue_email(message jsonb, queue_name text DEFAULT 'transactional_emails'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_log_id uuid;
    v_to text; v_subject text; v_context text;
    v_user_id uuid; v_ticket_id uuid;
    v_result jsonb; v_enriched_message jsonb;
BEGIN
    v_to := COALESCE(message->>'to', message->>'recipient_email', message->>'email_to');
    v_subject := message->>'subject';
    v_context := message->>'context';
    v_user_id := NULLIF(message->>'related_user_id','')::uuid;
    v_ticket_id := NULLIF(message->>'related_ticket_id','')::uuid;

    IF v_to IS NULL OR v_to = '' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Destinatário não informado');
    END IF;

    INSERT INTO public.email_send_logs (
        recipient_email, email_to, subject, context, related_user_id, related_ticket_id, status, template_name, provider
    ) VALUES (
        v_to, v_to, v_subject, v_context, v_user_id, v_ticket_id, 'queued', COALESCE(v_context, 'general'), 'lovable_emails'
    ) RETURNING id INTO v_log_id;

    v_enriched_message := message
      || jsonb_build_object(
        'to', v_to,
        'recipient_email', v_to,
        'message_id', v_log_id,
        'idempotency_key', COALESCE(message->>'idempotency_key', v_log_id::text),
        'purpose', COALESCE(message->>'purpose', 'transactional'),
        'from', COALESCE(message->>'from', 'FACOM Service Desk <noreply@notify.chamado.facom.com.br>'),
        'sender_domain', COALESCE(message->>'sender_domain', 'notify.chamado.facom.com.br'),
        'queued_at', COALESCE(message->>'queued_at', now()::text),
        'label', COALESCE(message->>'label', COALESCE(v_context, 'general'))
      );

    BEGIN
        SELECT pgmq.send(queue_name, v_enriched_message) INTO v_result;
        UPDATE public.email_send_logs
        SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('pgmq_id', v_result)
        WHERE id = v_log_id;
        RETURN jsonb_build_object('success', true, 'status', 'queued', 'log_id', v_log_id);
    EXCEPTION WHEN OTHERS THEN
        UPDATE public.email_send_logs
        SET status = 'failed', error_message = SQLERRM
        WHERE id = v_log_id;
        RETURN jsonb_build_object('success', false, 'error', SQLERRM);
    END;
END;
$function$;
