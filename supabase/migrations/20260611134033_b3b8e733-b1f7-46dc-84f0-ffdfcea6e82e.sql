-- Garantir permissões básicas para usuários autenticados (que inclui o perfil solicitante)
GRANT SELECT, INSERT, UPDATE ON public.tickets TO authenticated;
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT ON public.ticket_categories TO authenticated;
GRANT SELECT ON public.ticket_subcategories TO authenticated;
GRANT SELECT, INSERT ON public.ticket_attachments TO authenticated;

-- Garantir acesso a sequências e funções auxiliares se houver
-- (Para o RPC create_ticket_with_notification que é SECURITY DEFINER, o GRANT EXECUTE já deve existir, 
-- mas reforçamos os privilégios das tabelas que ele acessa internamente se necessário por outras partes do app)

-- Garantir acesso ao service_role para automações
GRANT ALL ON public.tickets TO service_role;
GRANT ALL ON public.profiles TO service_role;
GRANT ALL ON public.ticket_categories TO service_role;
GRANT ALL ON public.ticket_subcategories TO service_role;
GRANT ALL ON public.ticket_attachments TO service_role;
