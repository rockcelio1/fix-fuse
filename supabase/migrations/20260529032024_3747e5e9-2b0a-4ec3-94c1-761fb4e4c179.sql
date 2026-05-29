
DROP POLICY IF EXISTS "Admins can view all email logs" ON public.email_send_logs;
CREATE POLICY "Admins can view all email logs" ON public.email_send_logs
  FOR SELECT TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin','administrador','administrator','manager','coordenador'))
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.email = 'cpd@facom.com.br')
  );
GRANT SELECT ON public.email_send_logs TO authenticated;
