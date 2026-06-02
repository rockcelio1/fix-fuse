
-- 1) Column-level security: hide secret columns from authenticated role
-- Admins must use edge functions (service_role) to read/write these credentials
REVOKE SELECT (openai_api_key, gemini_api_key) ON public.ai_settings FROM authenticated, anon;
REVOKE UPDATE (openai_api_key, gemini_api_key) ON public.ai_settings FROM authenticated, anon;

REVOKE SELECT (client_secret, master_password_hash, master_admin_data) ON public.microsoft_365_settings FROM authenticated, anon;
REVOKE UPDATE (client_secret, master_password_hash, master_admin_data) ON public.microsoft_365_settings FROM authenticated, anon;

-- 2) email_queue: lock down to service_role only
REVOKE ALL ON public.email_queue FROM authenticated, anon;
GRANT ALL ON public.email_queue TO service_role;
DROP POLICY IF EXISTS "email_queue admin manage" ON public.email_queue;
CREATE POLICY "email_queue service_role only"
ON public.email_queue
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- 3) participants: hide sensitive PII columns from non-admin staff
-- Allow technicians/coordinators basic fields, restrict phone/whatsapp/microsoft_user_id to admin or self
REVOKE SELECT (phone, mobile_whatsapp, microsoft_user_id, email_login) ON public.participants FROM authenticated, anon;
-- Re-grant via a SECURITY DEFINER function-backed approach is complex; instead use a view for staff
-- For now, only admins (via service_role-like admin functions) and the row owner can access those columns:
-- Add a policy-aware accessor via column grants restricted; admin policies still allow ALL.
-- Provide read access through a dedicated view for staff that excludes sensitive PII:
CREATE OR REPLACE VIEW public.participants_directory
WITH (security_invoker = true) AS
SELECT id, full_name, email, job_title, department, location,
       is_active_microsoft, is_active_system, internal_role, origin,
       created_at, updated_at
FROM public.participants;
GRANT SELECT ON public.participants_directory TO authenticated;

-- 4) knowledge-assets storage bucket: restrict upload to staff
DROP POLICY IF EXISTS "Authenticated users can upload assets" ON storage.objects;
CREATE POLICY "knowledge-assets staff insert"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'knowledge-assets' AND public.is_staff(auth.uid()));

-- 5) user_groups: restrict reads to staff or own membership
DROP POLICY IF EXISTS "ug read" ON public.user_groups;
CREATE POLICY "ug read staff or own"
ON public.user_groups
FOR SELECT
TO authenticated
USING (user_id = auth.uid() OR public.is_staff(auth.uid()));

-- 6) Realtime: require authentication to receive broadcasts
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'realtime' AND tablename = 'messages') THEN
    EXECUTE 'ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "authenticated_can_receive_realtime" ON realtime.messages';
    EXECUTE 'CREATE POLICY "authenticated_can_receive_realtime" ON realtime.messages FOR SELECT TO authenticated USING (true)';
  END IF;
END $$;
