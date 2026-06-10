CREATE TABLE IF NOT EXISTS public.system_notification_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    position TEXT DEFAULT 'center',
    speed_factor FLOAT DEFAULT 1.0,
    theme_mode TEXT DEFAULT 'system_palette',
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.welcome_message_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT DEFAULT 'Seja bem-vindo!',
    description TEXT DEFAULT 'Estamos à disposição para ajudar no que for necessário.',
    icon_name TEXT DEFAULT 'Sparkles',
    duration_ms INTEGER DEFAULT 5000,
    is_enabled BOOLEAN DEFAULT true,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Inserir valores padrão
INSERT INTO public.system_notification_settings (position, speed_factor, theme_mode)
VALUES ('center', 1.0, 'system_palette')
ON CONFLICT DO NOTHING;

INSERT INTO public.welcome_message_settings (title, description, icon_name, duration_ms, is_enabled)
VALUES ('Seja bem-vindo!', 'Estamos à disposição para ajudar no que for necessário.', 'Sparkles', 5000, true)
ON CONFLICT DO NOTHING;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.system_notification_settings TO authenticated;
GRANT ALL ON public.system_notification_settings TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.welcome_message_settings TO authenticated;
GRANT ALL ON public.welcome_message_settings TO service_role;

ALTER TABLE public.system_notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.welcome_message_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all authenticated to read notification settings" ON public.system_notification_settings FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Allow admins to update notification settings" ON public.system_notification_settings FOR ALL USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'administrador'));

CREATE POLICY "Allow all authenticated to read welcome settings" ON public.welcome_message_settings FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Allow admins to update welcome settings" ON public.welcome_message_settings FOR ALL USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'administrador'));
