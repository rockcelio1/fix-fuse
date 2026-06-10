-- 1) Removemos a sobrecarga antiga (12 argumentos) para evitar ambiguidade no PostgREST
DROP FUNCTION IF EXISTS public.create_ticket_with_notification(text, text, uuid, uuid, text, text, uuid, text, text, text, text, text);

-- 2) Garantimos que a versão de 13 argumentos tenha permissões corretas
-- (O PostgREST precisa de permissão explícita em funções SECURITY DEFINER se o search_path foi alterado ou se houve REVOKE prévio)
GRANT EXECUTE ON FUNCTION public.create_ticket_with_notification(text, text, uuid, uuid, text, text, uuid, text, text, text, text, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_ticket_with_notification(text, text, uuid, uuid, text, text, uuid, text, text, text, text, text, uuid) TO service_role;

-- 3) Garantimos que as funções auxiliares de validação também tenham permissão
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_staff(uuid) TO authenticated;
