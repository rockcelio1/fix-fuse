-- 1. Feature Flags na app_settings (se não existirem)
INSERT INTO public.app_settings (key, value)
VALUES 
  ('VITE_ENABLE_TICKET_SOUND_NOTIFICATIONS', 'true'::jsonb),
  ('VITE_REQUIRE_RATING_BEFORE_NEW_TICKET', 'true'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 2. Controle de notificação no profiles
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS last_notification_seen_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS last_notification_sound_at TIMESTAMP WITH TIME ZONE;

-- 3. Campo event_key para idempotência em in_app_notifications
ALTER TABLE public.in_app_notifications 
ADD COLUMN IF NOT EXISTS event_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_in_app_notifications_event_key ON public.in_app_notifications(event_key) WHERE event_key IS NOT NULL;

-- 4. Índice para busca rápida de avaliações pendentes
CREATE INDEX IF NOT EXISTS idx_tickets_user_id_status_eval ON public.tickets (user_id, status) WHERE (status IN ('resolvido', 'fechado') AND rating IS NULL);

-- 5. Trigger para gerar event_key automática se não fornecida
CREATE OR REPLACE FUNCTION public.tr_generate_notification_event_key()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.event_key IS NULL THEN
        NEW.event_key := 'notif_' || encode(gen_random_bytes(12), 'hex');
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS tr_in_app_notifications_event_key ON public.in_app_notifications;
CREATE TRIGGER tr_in_app_notifications_event_key
BEFORE INSERT ON public.in_app_notifications
FOR EACH ROW EXECUTE FUNCTION public.tr_generate_notification_event_key();

-- 6. Tabela de logs de notificação (auditoria)
CREATE TABLE IF NOT EXISTS public.notification_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id),
    recipient TEXT,
    ticket_id UUID REFERENCES public.tickets(id),
    event_key TEXT,
    event_type TEXT NOT NULL,
    status TEXT,
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;
GRANT INSERT, SELECT ON public.notification_logs TO authenticated;
GRANT ALL ON public.notification_logs TO service_role;

CREATE POLICY "Users can view their own notification logs" ON public.notification_logs FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own notification logs" ON public.notification_logs FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
