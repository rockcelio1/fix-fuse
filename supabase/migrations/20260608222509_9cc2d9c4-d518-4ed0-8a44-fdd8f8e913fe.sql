
-- 1) credential_versions: drop unsafe SELECT policy and recreate using only secure helpers
DROP POLICY IF EXISTS "Authorized users can view cofre history" ON public.credential_versions;

CREATE POLICY "Authorized users can view cofre history"
ON public.credential_versions
FOR SELECT
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND p.can_edit_credentials = true
  )
);

-- 2) storage.objects: tighten INSERT policy for ticket-attachments to require a viewable ticket
DROP POLICY IF EXISTS "att storage insert auth" ON storage.objects;

CREATE POLICY "att storage insert auth"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'ticket-attachments'
  AND auth.uid() IS NOT NULL
  AND (storage.foldername(name))[1] IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.tickets t
    WHERE t.id::text = (storage.foldername(name))[1]
      AND public.can_view_ticket(t.id)
  )
);
