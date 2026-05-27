-- Fix Tickets RLS: Users only see their own tickets, unless staff/group coordinators
DROP POLICY IF EXISTS "tickets select" ON public.tickets;
CREATE POLICY "tickets select" ON public.tickets
FOR SELECT 
TO authenticated
USING (
  (user_id = auth.uid()) OR 
  (assigned_to = auth.uid()) OR 
  is_admin(auth.uid()) OR 
  ((group_id IS NOT NULL) AND user_in_group(auth.uid(), group_id)) OR 
  ((group_id IS NOT NULL) AND user_coordinates_group(auth.uid(), group_id))
);

-- Fix Ticket Evaluations RLS: Users only see their own evaluations
DROP POLICY IF EXISTS "Users can view their own evaluations" ON public.ticket_evaluations;
CREATE POLICY "Users can view their own evaluations" ON public.ticket_evaluations
FOR SELECT
TO authenticated
USING (
  (user_id = auth.uid()) OR
  (EXISTS (
    SELECT 1 FROM user_roles 
    WHERE user_id = auth.uid() 
    AND role IN ('administrador', 'tecnico', 'coordenador')
  ))
);

-- Ensure knowledge articles are viewable by all authenticated users
DROP POLICY IF EXISTS "kb read" ON public.knowledge_articles;
CREATE POLICY "kb read" ON public.knowledge_articles
FOR SELECT
TO authenticated
USING (is_published = true OR is_staff(auth.uid()));

DROP POLICY IF EXISTS "kbcat read" ON public.knowledge_categories;
CREATE POLICY "kbcat read" ON public.knowledge_categories
FOR SELECT
TO authenticated
USING (true);
