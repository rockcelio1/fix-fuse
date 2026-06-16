GRANT SELECT ON public.email_send_log TO authenticated;
GRANT SELECT ON public.email_send_logs TO authenticated;
GRANT ALL ON public.email_send_log TO service_role;
GRANT ALL ON public.email_send_logs TO service_role;