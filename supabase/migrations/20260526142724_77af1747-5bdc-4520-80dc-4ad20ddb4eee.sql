
-- Revoke anon execute on SECURITY DEFINER helpers
REVOKE EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.current_user_has_any_role(public.app_role[]) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.is_admin(UUID) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.is_staff(UUID) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.user_in_group(UUID, UUID) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.user_coordinates_group(UUID, UUID) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.can_view_ticket(UUID) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.apply_ticket_sla() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, public;

GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_has_any_role(public.app_role[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_staff(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_in_group(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_coordinates_group(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_ticket(UUID) TO authenticated;

-- Fix search_path on remaining functions
ALTER FUNCTION public.generate_ticket_number() SET search_path = public;
ALTER FUNCTION public.touch_updated_at() SET search_path = public;

-- Tighten permissive INSERT policies
DROP POLICY IF EXISTS "notif insert any auth" ON public.notifications;
CREATE POLICY "notif insert staff or self" ON public.notifications FOR INSERT TO authenticated
WITH CHECK (public.is_staff(auth.uid()) OR user_id = auth.uid());

DROP POLICY IF EXISTS "audit insert any" ON public.audit_logs;
CREATE POLICY "audit insert self" ON public.audit_logs FOR INSERT TO authenticated
WITH CHECK (actor_id = auth.uid() OR actor_id IS NULL);

DROP POLICY IF EXISTS "att storage insert" ON storage.objects;
CREATE POLICY "att storage insert auth" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'ticket-attachments' AND auth.uid()::text = (storage.foldername(name))[1]);
