-- Restringe notificações administrativas APENAS para cpd@facom.com.br
CREATE OR REPLACE FUNCTION public.get_mandatory_admin_recipients()
 RETURNS TABLE(user_id uuid, email text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT u.id, u.email
  FROM auth.users u
  WHERE u.email = 'cpd@facom.com.br';
$function$;

-- Remove da fila de entrega itens pendentes/retentando endereçados a outros e-mails
DELETE FROM public.notification_delivery_queue
WHERE recipient_email IS DISTINCT FROM 'cpd@facom.com.br'
  AND status IN ('pending','retrying','failed');

-- Remove notificações in-app/master dirigidas a outros administradores que não cpd@facom.com.br
DELETE FROM public.notifications
WHERE recipient_role = 'administrador'
  AND (recipient_email IS NULL OR recipient_email <> 'cpd@facom.com.br');

DELETE FROM public.in_app_notifications
WHERE user_id IN (
  SELECT ur.user_id
  FROM public.user_roles ur
  JOIN public.profiles p ON p.id = ur.user_id
  WHERE ur.role = 'administrador'::app_role
    AND (p.email IS NULL OR p.email <> 'cpd@facom.com.br')
);