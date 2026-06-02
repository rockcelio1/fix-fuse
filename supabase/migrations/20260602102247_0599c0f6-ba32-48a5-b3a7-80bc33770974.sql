
-- Fix security findings: tighten RLS policies and remove permissive/public access

-- 1) ai_settings: admin-only
DROP POLICY IF EXISTS "Admin users can manage AI settings" ON public.ai_settings;
CREATE POLICY "ai_settings admin manage" ON public.ai_settings
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

-- 2) backup_jobs: admin authenticated only
DROP POLICY IF EXISTS "Admins can manage backup jobs" ON public.backup_jobs;
CREATE POLICY "backup_jobs admin manage" ON public.backup_jobs
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));
REVOKE ALL ON public.backup_jobs FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.backup_jobs TO authenticated;

-- 3) participants: staff/self
DROP POLICY IF EXISTS "Users can view participants" ON public.participants;
CREATE POLICY "participants read staff or self" ON public.participants
  FOR SELECT TO authenticated
  USING (public.is_staff(auth.uid()) OR id = auth.uid());

-- 4) profiles: drop anon-readable policy
DROP POLICY IF EXISTS "Anon can check profile confirmation status" ON public.profiles;

-- 5) system_audit_logs: admin SELECT only
DROP POLICY IF EXISTS "Admins can view audit logs" ON public.system_audit_logs;
CREATE POLICY "audit logs admin read" ON public.system_audit_logs
  FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

-- 6) system_settings: admin-only authenticated
DROP POLICY IF EXISTS "Admins can manage system settings" ON public.system_settings;
CREATE POLICY "system_settings admin manage" ON public.system_settings
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));
REVOKE ALL ON public.system_settings FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.system_settings TO authenticated;

-- 7) internal_groups / internal_group_members: admin only
DROP POLICY IF EXISTS "Admins can manage internal groups" ON public.internal_groups;
CREATE POLICY "internal_groups admin manage" ON public.internal_groups
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "internal_groups read staff" ON public.internal_groups
  FOR SELECT TO authenticated
  USING (public.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Admins can manage group members" ON public.internal_group_members;
CREATE POLICY "internal_group_members admin manage" ON public.internal_group_members
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "internal_group_members read staff" ON public.internal_group_members
  FOR SELECT TO authenticated
  USING (public.is_staff(auth.uid()));

-- 8) auth_provider_settings: authenticated only
DROP POLICY IF EXISTS "Public read for auth_provider_settings" ON public.auth_provider_settings;
CREATE POLICY "auth_provider_settings read authenticated" ON public.auth_provider_settings
  FOR SELECT TO authenticated
  USING (true);

-- 9) email_notifications_settings: authenticated only
DROP POLICY IF EXISTS "Anyone can view notification settings" ON public.email_notifications_settings;
CREATE POLICY "email_notifications_settings read authenticated" ON public.email_notifications_settings
  FOR SELECT TO authenticated
  USING (true);

-- 10) knowledge_comments: authenticated only
DROP POLICY IF EXISTS "Anyone can view comments" ON public.knowledge_comments;
CREATE POLICY "knowledge_comments read authenticated" ON public.knowledge_comments
  FOR SELECT TO authenticated
  USING (true);

-- 11) sso_settings: authenticated only
DROP POLICY IF EXISTS "Public can view active SSO settings" ON public.sso_settings;
CREATE POLICY "sso_settings read authenticated" ON public.sso_settings
  FOR SELECT TO authenticated
  USING (active = true);

-- 12) user_roles: drop over-permissive public policy
DROP POLICY IF EXISTS "Users can view their own roles" ON public.user_roles;

-- 13) Storage: remove public/anon policies for backups & ticket-attachments & knowledge-assets listing
DROP POLICY IF EXISTS "Backups are viewable by everyone" ON storage.objects;
DROP POLICY IF EXISTS "Public access to backups" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete backups" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload backups" ON storage.objects;
DROP POLICY IF EXISTS "Admins can upload backups" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete backups" ON storage.objects;

CREATE POLICY "backups admin read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'backups' AND public.is_admin(auth.uid()));
CREATE POLICY "backups admin insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'backups' AND public.is_admin(auth.uid()));
CREATE POLICY "backups admin update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'backups' AND public.is_admin(auth.uid()))
  WITH CHECK (bucket_id = 'backups' AND public.is_admin(auth.uid()));
CREATE POLICY "backups admin delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'backups' AND public.is_admin(auth.uid()));

-- ticket-attachments: remove public access policies; keep authenticated 'att storage *'
DROP POLICY IF EXISTS "Public Access to ticket-attachments" ON storage.objects;
DROP POLICY IF EXISTS "Allow uploads to ticket-attachments" ON storage.objects;
