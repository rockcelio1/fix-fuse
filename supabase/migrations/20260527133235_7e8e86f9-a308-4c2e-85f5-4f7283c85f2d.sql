-- Make the bucket public
UPDATE storage.buckets SET public = true WHERE id = 'ticket-attachments';

-- Ensure policies exist for ticket-attachments
-- Note: Using DO block to avoid error if policies already exist
DO $$ 
BEGIN
    -- Policy for public read access
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'objects' 
        AND schemaname = 'storage' 
        AND policyname = 'Public Access to ticket-attachments'
    ) THEN
        CREATE POLICY "Public Access to ticket-attachments" ON storage.objects
        FOR SELECT USING (bucket_id = 'ticket-attachments');
    END IF;

    -- Policy for authenticated/anon uploads
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'objects' 
        AND schemaname = 'storage' 
        AND policyname = 'Allow uploads to ticket-attachments'
    ) THEN
        CREATE POLICY "Allow uploads to ticket-attachments" ON storage.objects
        FOR INSERT WITH CHECK (bucket_id = 'ticket-attachments');
    END IF;
END $$;
