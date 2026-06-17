REVOKE EXECUTE ON FUNCTION public.resolve_email_provider(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.resolve_email_provider(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.resolve_email_provider(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_email_provider(text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.enqueue_email(jsonb, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.enqueue_email(jsonb, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.enqueue_email(jsonb, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_email(jsonb, text) TO service_role;