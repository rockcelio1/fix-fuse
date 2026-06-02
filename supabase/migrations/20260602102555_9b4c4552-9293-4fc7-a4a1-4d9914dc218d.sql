
-- 1) Remove privilege escalation via profiles.job_title
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role IN ('administrador'::app_role)
  );
END;
$$;

-- 2) knowledge-assets bucket: restrict UPDATE/DELETE to staff
DROP POLICY IF EXISTS "Authenticated users can delete assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update assets" ON storage.objects;
CREATE POLICY "knowledge-assets staff delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'knowledge-assets' AND public.is_staff(auth.uid()));
CREATE POLICY "knowledge-assets staff update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'knowledge-assets' AND public.is_staff(auth.uid()))
  WITH CHECK (bucket_id = 'knowledge-assets' AND public.is_staff(auth.uid()));

-- 3) email_queue: fix wrong role name ('admin' -> 'administrador')
DROP POLICY IF EXISTS "Admins can manage email queue" ON public.email_queue;
DROP POLICY IF EXISTS "Admins can view all email queue items" ON public.email_queue;
CREATE POLICY "email_queue admin manage" ON public.email_queue
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

-- 4) email_queue_all view: enforce invoker security (PG15+)
ALTER VIEW public.email_queue_all SET (security_invoker = true);
