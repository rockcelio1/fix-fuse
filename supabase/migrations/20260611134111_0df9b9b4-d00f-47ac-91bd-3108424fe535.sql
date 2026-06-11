-- Garantir que usuários autenticados possam executar a função de criação de chamados
GRANT EXECUTE ON FUNCTION public.create_ticket_with_notification(text, text, uuid, uuid, text, text, uuid, text, text, text, text, text, uuid) TO authenticated;

-- Garantir acesso a funções de verificação de permissão
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_staff(uuid) TO authenticated;

-- Algumas vezes o erro 'Failed to fetch' no Supabase ocorre por falta de permissão 
-- que retorna 403 ou 401 e o client JS interpreta mal se houver erro de rede intermitente.
-- Reforçamos os privilégios básicos.
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO anon;
