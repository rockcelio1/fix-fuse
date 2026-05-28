DROP POLICY IF EXISTS "Admins can manage SMTP settings" ON public.smtp_settings;
CREATE POLICY "Admins can manage SMTP settings"
ON public.smtp_settings
FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'administrador'))
WITH CHECK (public.has_role(auth.uid(), 'administrador'));