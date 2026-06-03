
-- 1) ai_chat_logs — only authenticated, bind to auth.uid()
DROP POLICY IF EXISTS "Users can insert their own AI chat logs" ON public.ai_chat_logs;
DROP POLICY IF EXISTS "Users can view their own AI chat logs" ON public.ai_chat_logs;
CREATE POLICY "ai_chat_logs insert own"
ON public.ai_chat_logs FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());
CREATE POLICY "ai_chat_logs select own or admin"
ON public.ai_chat_logs FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

-- 2) export_jobs / export_packages — switch to is_admin()
DROP POLICY IF EXISTS "Admins can manage all export jobs" ON public.export_jobs;
DROP POLICY IF EXISTS "Admins can manage export packages" ON public.export_packages;
CREATE POLICY "export_jobs admin manage"
ON public.export_jobs FOR ALL TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "export_packages admin manage"
ON public.export_packages FOR ALL TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

-- 3) Drop legacy {public}-role duplicates (authenticated equivalents already exist)
DROP POLICY IF EXISTS "Users can create their own tickets" ON public.tickets;
DROP POLICY IF EXISTS "Users can view their own tickets" ON public.tickets;
DROP POLICY IF EXISTS "Users can create comments" ON public.knowledge_comments;
DROP POLICY IF EXISTS "Users can delete their own comments" ON public.knowledge_comments;
DROP POLICY IF EXISTS "Users can update their own comments" ON public.knowledge_comments;
DROP POLICY IF EXISTS "Anyone can insert subjects" ON public.ticket_subjects;
DROP POLICY IF EXISTS "Users can insert their own evaluations" ON public.ticket_evaluations;
DROP POLICY IF EXISTS "Admins can view auth logs" ON public.auth_logs;
DROP POLICY IF EXISTS "Service role can insert send log" ON public.email_send_logs;
DROP POLICY IF EXISTS "Service role can read send log" ON public.email_send_logs;
DROP POLICY IF EXISTS "Service role can update send log" ON public.email_send_logs;

-- Recreate the user-write/eval policies on {authenticated}
CREATE POLICY "knowledge_comments insert own"
ON public.knowledge_comments FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());
CREATE POLICY "knowledge_comments delete own or admin"
ON public.knowledge_comments FOR DELETE TO authenticated
USING (user_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "knowledge_comments update own"
ON public.knowledge_comments FOR UPDATE TO authenticated
USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "ticket_subjects insert authenticated"
ON public.ticket_subjects FOR INSERT TO authenticated
WITH CHECK (true);

CREATE POLICY "ticket_evaluations insert own"
ON public.ticket_evaluations FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());

-- 4) Internal/service-only tables — drop {public} policies, keep service_role only
DROP POLICY IF EXISTS "Internal service only" ON public.auth_confirmation_codes;
CREATE POLICY "auth_confirmation_codes service only"
ON public.auth_confirmation_codes FOR ALL TO service_role
USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role can manage send state" ON public.email_send_state;
CREATE POLICY "email_send_state service all"
ON public.email_send_state FOR ALL TO service_role
USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role can insert tokens" ON public.email_unsubscribe_tokens;
DROP POLICY IF EXISTS "Service role can mark tokens as used" ON public.email_unsubscribe_tokens;
DROP POLICY IF EXISTS "Service role can read tokens" ON public.email_unsubscribe_tokens;
CREATE POLICY "email_unsubscribe_tokens service all"
ON public.email_unsubscribe_tokens FOR ALL TO service_role
USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role can insert suppressed emails" ON public.suppressed_emails;
DROP POLICY IF EXISTS "Service role can read suppressed emails" ON public.suppressed_emails;
CREATE POLICY "suppressed_emails service all"
ON public.suppressed_emails FOR ALL TO service_role
USING (true) WITH CHECK (true);
CREATE POLICY "suppressed_emails admin read"
ON public.suppressed_emails FOR SELECT TO authenticated
USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Service role only" ON public.verification_codes;
CREATE POLICY "verification_codes service only"
ON public.verification_codes FOR ALL TO service_role
USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Admins can view microsoft_365_import_history" ON public.microsoft_365_import_history;
CREATE POLICY "microsoft_365_import_history admin read"
ON public.microsoft_365_import_history FOR SELECT TO authenticated
USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Admins can manage microsoft_365_settings" ON public.microsoft_365_settings;
CREATE POLICY "microsoft_365_settings admin manage"
ON public.microsoft_365_settings FOR ALL TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

-- 5) Function search_path hardening (13 functions in public)
ALTER FUNCTION public.check_unrated_tickets() SET search_path = public;
ALTER FUNCTION public.create_default_notification_preferences() SET search_path = public;
ALTER FUNCTION public.delete_email(text, bigint) SET search_path = public;
ALTER FUNCTION public.enqueue_email(jsonb, text) SET search_path = public;
ALTER FUNCTION public.ensure_single_active_smtp() SET search_path = public;
ALTER FUNCTION public.export_participants_to_users(text) SET search_path = public;
ALTER FUNCTION public.handle_new_user() SET search_path = public;
ALTER FUNCTION public.move_to_dlq(text, text, bigint, jsonb) SET search_path = public;
ALTER FUNCTION public.read_email_batch(text, integer, integer) SET search_path = public;
ALTER FUNCTION public.send_welcome_email(uuid) SET search_path = public;
ALTER FUNCTION public.update_updated_at_column() SET search_path = public;
ALTER FUNCTION public.validate_requester_data() SET search_path = public;
ALTER FUNCTION public.validate_ticket_requester() SET search_path = public;

-- 6) Lock down SECURITY DEFINER functions — revoke from anon/public
DO $$
DECLARE
  fn text;
  internal_fns text[] := ARRAY[
    'public.create_admin_notification(text,text,text,text,uuid,uuid,text,text,jsonb)',
    'public.create_ticket_with_notification(text,text,uuid,uuid,text,text,uuid,text,text,text,text,text)',
    'public.delete_email(text,bigint)',
    'public.enqueue_email(jsonb,text)',
    'public.enqueue_email(text,jsonb)',
    'public.export_participants_to_users(text)',
    'public.get_mandatory_admin_recipients()',
    'public.get_public_tables()',
    'public.get_system_health_stats()',
    'public.get_table_columns(text)',
    'public.move_to_dlq(text,text,bigint,jsonb)',
    'public.read_email_batch(text,integer,integer)',
    'public.repair_admin_notifications()',
    'public.send_welcome_email(uuid)'
  ];
  helper_fns text[] := ARRAY[
    'public.is_admin()',
    'public.is_admin(uuid)',
    'public.is_admin_user()',
    'public.is_staff(uuid)',
    'public.has_role(uuid,public.app_role)',
    'public.current_user_has_any_role(public.app_role[])',
    'public.user_in_group(uuid,uuid)',
    'public.user_coordinates_group(uuid,uuid)',
    'public.can_view_ticket(uuid)',
    'public.increment_article_views(uuid)'
  ];
BEGIN
  FOREACH fn IN ARRAY internal_fns LOOP
    BEGIN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn);
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
  END LOOP;
  FOREACH fn IN ARRAY helper_fns LOOP
    BEGIN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', fn);
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', fn);
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
  END LOOP;
END $$;
