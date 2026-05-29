-- Update export_packages table
ALTER TABLE public.export_packages 
ADD COLUMN IF NOT EXISTS installer_type TEXT,
ADD COLUMN IF NOT EXISTS validation_status TEXT DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS error_message TEXT,
ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP WITH TIME ZONE DEFAULT (now() + interval '7 days');

-- Update export_jobs table
ALTER TABLE public.export_jobs
ADD COLUMN IF NOT EXISTS installer_type TEXT;

-- Create storage bucket for backups if not exists
INSERT INTO storage.buckets (id, name, public)
VALUES ('backups', 'backups', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for backups
CREATE POLICY "Backups are viewable by everyone" 
ON storage.objects FOR SELECT 
USING (bucket_id = 'backups');

CREATE POLICY "Authenticated users can upload backups" 
ON storage.objects FOR INSERT 
WITH CHECK (bucket_id = 'backups' AND auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can delete backups" 
ON storage.objects FOR DELETE 
USING (bucket_id = 'backups' AND auth.role() = 'authenticated');
