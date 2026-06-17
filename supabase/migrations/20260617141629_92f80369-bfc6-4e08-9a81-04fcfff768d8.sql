DROP POLICY IF EXISTS "Users can view their own email logs" ON public.email_send_logs;

CREATE POLICY "Users can view their own email logs"
  ON public.email_send_logs
  FOR SELECT
  TO authenticated
  USING (related_user_id = auth.uid());