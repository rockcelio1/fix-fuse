CREATE TABLE IF NOT EXISTS public.external_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key_name TEXT NOT NULL UNIQUE,
  key_value TEXT NOT NULL,
  provider TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.external_settings TO authenticated;
GRANT ALL ON public.external_settings TO service_role;

ALTER TABLE public.external_settings ENABLE ROW LEVEL SECURITY;

-- Política para permitir que administradores gerenciem as configurações
CREATE POLICY "Admins can manage external settings" ON public.external_settings
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = auth.uid()
      AND (profiles.role = 'admin' OR profiles.role = 'administrador' OR profiles.role = 'administrator' OR profiles.email = 'cpd@facom.com.br')
    )
  );

-- Gatilho para updated_at
CREATE OR REPLACE FUNCTION public.update_external_settings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = timezone('utc'::text, now());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_external_settings_updated_at
BEFORE UPDATE ON public.external_settings
FOR EACH ROW
EXECUTE FUNCTION public.update_external_settings_updated_at();
