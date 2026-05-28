-- Create table for SMTP settings
CREATE TABLE IF NOT EXISTS public.smtp_settings (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    host TEXT NOT NULL,
    port INTEGER NOT NULL DEFAULT 587,
    "user" TEXT NOT NULL,
    password TEXT NOT NULL,
    encryption TEXT NOT NULL DEFAULT 'tls', -- 'tls', 'ssl', or 'none'
    sender_email TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Use GRANT to set permissions for different roles.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.smtp_settings TO authenticated;
GRANT ALL ON public.smtp_settings TO service_role;

-- Enable Row Level Security
ALTER TABLE public.smtp_settings ENABLE ROW LEVEL SECURITY;

-- Create policies for user access (admin only should access this, but usually authenticated for simplicity if admin role check is handled in UI)
-- Assuming the app has a role-based access check in UI.
CREATE POLICY "Admins can manage SMTP settings" 
ON public.smtp_settings 
FOR ALL 
USING (
  EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE profiles.id = auth.uid() 
    AND profiles.role = 'administrador'
  )
);

-- Add a trigger for automatic timestamp updates
CREATE TRIGGER update_smtp_settings_updated_at
BEFORE UPDATE ON public.smtp_settings
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Update email_notifications_settings to include a column for the method
ALTER TABLE public.email_notifications_settings ADD COLUMN IF NOT EXISTS use_smtp BOOLEAN DEFAULT false;
