ALTER TABLE public.ai_settings 
ADD COLUMN IF NOT EXISTS beep_sound TEXT DEFAULT '/sounds/notification.mp3',
ADD COLUMN IF NOT EXISTS beep_enabled BOOLEAN DEFAULT true;

-- Ensure public access to ai_settings if not already set (for standard user beep preferences)
GRANT SELECT ON public.ai_settings TO authenticated;
GRANT SELECT ON public.ai_settings TO anon;
