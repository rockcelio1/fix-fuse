-- Create function to update timestamps if it doesn't exist
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Create table for Microsoft 365 settings
CREATE TABLE public.microsoft_365_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  client_secret TEXT NOT NULL,
  last_sync_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Grant access to roles
GRANT SELECT, INSERT, UPDATE, DELETE ON public.microsoft_365_settings TO authenticated;
GRANT ALL ON public.microsoft_365_settings TO service_role;

-- Enable RLS
ALTER TABLE public.microsoft_365_settings ENABLE ROW LEVEL SECURITY;

-- Only administrators can manage Microsoft 365 settings
CREATE POLICY "Admins can manage microsoft_365_settings" 
ON public.microsoft_365_settings
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_roles.user_id = auth.uid()
    AND user_roles.role = 'administrador'
  )
);

-- Create table for Microsoft 365 import history
CREATE TABLE public.microsoft_365_import_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  imported_by UUID REFERENCES auth.users(id),
  users_count INTEGER NOT NULL,
  status TEXT NOT NULL, -- 'success', 'error'
  error_message TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Grant access to roles
GRANT SELECT, INSERT, UPDATE, DELETE ON public.microsoft_365_import_history TO authenticated;
GRANT ALL ON public.microsoft_365_import_history TO service_role;

-- Enable RLS
ALTER TABLE public.microsoft_365_import_history ENABLE ROW LEVEL SECURITY;

-- Only administrators can view import history
CREATE POLICY "Admins can view microsoft_365_import_history" 
ON public.microsoft_365_import_history
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_roles.user_id = auth.uid()
    AND user_roles.role = 'administrador'
  )
);

-- Trigger for microsoft_365_settings
CREATE TRIGGER update_microsoft_365_settings_updated_at
BEFORE UPDATE ON public.microsoft_365_settings
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
