REVOKE EXECUTE ON FUNCTION public.update_own_requester_profile(text, text, text, text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.update_own_requester_profile(text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_own_requester_profile(text, text, text, text, text) TO authenticated;