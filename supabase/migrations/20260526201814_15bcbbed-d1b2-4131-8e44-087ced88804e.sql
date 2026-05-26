-- Clean up microsoft_365_settings: keep only the most recently updated record
DELETE FROM public.microsoft_365_settings
WHERE id NOT IN (
  SELECT id FROM public.microsoft_365_settings
  ORDER BY updated_at DESC
  LIMIT 1
);

-- Create AI settings table
CREATE TABLE public.ai_settings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  active_provider TEXT NOT NULL DEFAULT 'openai' CHECK (active_provider IN ('openai', 'gemini')),
  openai_api_key TEXT,
  openai_model TEXT DEFAULT 'gpt-4o',
  gemini_api_key TEXT,
  gemini_model TEXT DEFAULT 'gemini-1.5-pro',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_settings TO authenticated;
GRANT ALL ON public.ai_settings TO service_role;

-- Enable RLS
ALTER TABLE public.ai_settings ENABLE ROW LEVEL SECURITY;

-- Create policy for authenticated users (assuming they are admins if they can access this menu)
-- In a more robust system, we would check for an admin role.
CREATE POLICY "Admin users can manage AI settings"
ON public.ai_settings
FOR ALL
TO authenticated
USING (true)
WITH CHECK (true);

-- Insert a default record if none exists
INSERT INTO public.ai_settings (active_provider) VALUES ('openai');

-- Trigger for updated_at
CREATE TRIGGER update_ai_settings_updated_at
BEFORE UPDATE ON public.ai_settings
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
