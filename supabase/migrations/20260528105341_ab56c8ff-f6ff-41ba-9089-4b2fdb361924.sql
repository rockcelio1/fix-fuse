-- Create storage bucket for knowledge base assets
INSERT INTO storage.buckets (id, name, public) VALUES ('knowledge-assets', 'knowledge-assets', true) ON CONFLICT (id) DO NOTHING;

-- Policies for public access
CREATE POLICY "Public Access" ON storage.objects FOR SELECT USING (bucket_id = 'knowledge-assets');

-- Policies for authenticated users to upload
CREATE POLICY "Authenticated users can upload assets" 
ON storage.objects FOR INSERT 
TO authenticated 
WITH CHECK (bucket_id = 'knowledge-assets');

-- Policies for authenticated users to update
CREATE POLICY "Authenticated users can update assets" 
ON storage.objects FOR UPDATE 
TO authenticated 
USING (bucket_id = 'knowledge-assets');

-- Policies for authenticated users to delete
CREATE POLICY "Authenticated users can delete assets" 
ON storage.objects FOR DELETE 
TO authenticated 
USING (bucket_id = 'knowledge-assets');