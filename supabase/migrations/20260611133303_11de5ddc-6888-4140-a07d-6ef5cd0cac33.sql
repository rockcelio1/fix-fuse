-- 1. Políticas para Tickets
DROP POLICY IF EXISTS "tickets_select_own" ON public.tickets;
CREATE POLICY "tickets_select_own" ON public.tickets
FOR SELECT TO authenticated
USING (
  auth.uid() = user_id OR 
  public.is_admin(auth.uid()) OR 
  public.is_staff(auth.uid())
);

-- 2. Políticas para Avaliações
DROP POLICY IF EXISTS "evaluations_select_own" ON public.ticket_evaluations;
CREATE POLICY "evaluations_select_own" ON public.ticket_evaluations
FOR SELECT TO authenticated
USING (
  auth.uid() = user_id OR 
  public.is_admin(auth.uid()) OR 
  public.is_staff(auth.uid())
);

-- 3. Políticas para Perfis
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles
FOR SELECT TO authenticated
USING (
  id = auth.uid() OR 
  public.is_admin(auth.uid()) OR 
  public.is_staff(auth.uid())
);

-- 4. Garantir permissões de leitura em tabelas auxiliares
GRANT SELECT ON public.ticket_categories TO authenticated;
GRANT SELECT ON public.ticket_subcategories TO authenticated;
GRANT SELECT ON public.departments TO authenticated;
GRANT SELECT ON public.technical_groups TO authenticated;
