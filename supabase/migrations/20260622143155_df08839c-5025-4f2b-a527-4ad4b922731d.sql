
DROP POLICY IF EXISTS "Public Access" ON storage.objects;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='storage' AND tablename='objects'
      AND policyname='knowledge-assets authenticated read'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "knowledge-assets authenticated read"
        ON storage.objects
        FOR SELECT
        TO authenticated
        USING (bucket_id = 'knowledge-assets')
    $p$;
  END IF;
END $$;
