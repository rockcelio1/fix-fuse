
CREATE POLICY "issue_reports_storage_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'issue-reports'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "issue_reports_storage_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'issue-reports'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin(auth.uid())
      OR public.has_role(auth.uid(),'coordenador')
    )
  );

CREATE POLICY "issue_reports_storage_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'issue-reports'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin(auth.uid())
    )
  );
