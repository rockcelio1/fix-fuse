CREATE TABLE IF NOT EXISTS public.ticket_drafts (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL DEFAULT 'Rascunho sem nome',
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    last_modified TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_drafts TO authenticated;
GRANT ALL ON public.ticket_drafts TO service_role;
ALTER TABLE public.ticket_drafts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own drafts" ON public.ticket_drafts
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.ticket_draft_logs (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    status TEXT NOT NULL, -- 'success', 'error'
    message TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.ticket_draft_logs TO authenticated;
GRANT ALL ON public.ticket_draft_logs TO service_role;
ALTER TABLE public.ticket_draft_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own draft logs" ON public.ticket_draft_logs
    FOR SELECT USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.system_message_settings (
    message_type TEXT NOT NULL PRIMARY KEY, -- 'success', 'error', 'warning', 'info', 'draft'
    animation_type TEXT NOT NULL DEFAULT 'curtain',
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.system_message_settings TO authenticated;
GRANT ALL ON public.system_message_settings TO service_role;
ALTER TABLE public.system_message_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "All authenticated users can read message settings" ON public.system_message_settings
    FOR SELECT USING (true);

CREATE POLICY "Admins can manage message settings" ON public.system_message_settings
    FOR ALL USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'));

-- Initial default settings
INSERT INTO public.system_message_settings (message_type, animation_type)
VALUES 
    ('success', 'curtain'),
    ('error', 'cascade'),
    ('warning', 'slide'),
    ('info', 'fade'),
    ('draft', 'zoom')
ON CONFLICT (message_type) DO NOTHING;
