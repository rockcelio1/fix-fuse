
DROP POLICY IF EXISTS "Anyone can view subjects" ON public.ticket_subjects;
CREATE POLICY "ticket_subjects read authenticated" ON public.ticket_subjects
  FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    current_email TEXT;
BEGIN
    SELECT email INTO current_email FROM auth.users WHERE id = auth.uid();
    RETURN (current_email = 'cpd@facom.com.br') OR EXISTS (
        SELECT 1 FROM public.user_roles
        WHERE user_id = auth.uid()
        AND role IN ('administrador'::app_role, 'coordenador'::app_role)
    );
END;
$$;
