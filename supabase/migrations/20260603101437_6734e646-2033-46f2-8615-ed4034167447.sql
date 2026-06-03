-- 1) Função que força o destinatário único na fila administrativa
CREATE OR REPLACE FUNCTION public.enforce_admin_queue_recipient()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.recipient_email IS DISTINCT FROM 'cpd@facom.com.br' THEN
    NEW.recipient_email := 'cpd@facom.com.br';
  END IF;
  RETURN NEW;
END;
$$;

-- 2) Trigger BEFORE INSERT/UPDATE
DROP TRIGGER IF EXISTS trg_enforce_admin_queue_recipient ON public.notification_delivery_queue;
CREATE TRIGGER trg_enforce_admin_queue_recipient
BEFORE INSERT OR UPDATE OF recipient_email ON public.notification_delivery_queue
FOR EACH ROW
EXECUTE FUNCTION public.enforce_admin_queue_recipient();

-- 3) Arquivar registros históricos destinados a outros e-mails
UPDATE public.notification_delivery_queue
SET status = 'archived',
    last_error = COALESCE(last_error, '') ||
                 CASE WHEN last_error IS NULL OR last_error = '' THEN '' ELSE ' | ' END ||
                 'Arquivado em ' || now()::text ||
                 ' após centralização das notificações administrativas em cpd@facom.com.br.',
    updated_at = now()
WHERE recipient_email <> 'cpd@facom.com.br'
  AND status <> 'archived';