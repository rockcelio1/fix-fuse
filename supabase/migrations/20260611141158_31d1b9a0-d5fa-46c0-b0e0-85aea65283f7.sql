-- 1. Tabela de Alertas de Segurança
CREATE TABLE IF NOT EXISTS public.security_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id),
    reason TEXT NOT NULL,
    severity TEXT DEFAULT 'high',
    details JSONB,
    resolved BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

GRANT SELECT, UPDATE ON public.security_alerts TO authenticated;
GRANT ALL ON public.security_alerts TO service_role;
ALTER TABLE public.security_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view all alerts" ON public.security_alerts
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.profiles
            WHERE profiles.id = auth.uid() AND profiles.role = 'administrador'
        )
    );

-- 2. Função de Verificação de Limiar de Segurança
CREATE OR REPLACE FUNCTION public.check_security_threshold()
RETURNS TRIGGER AS $$
DECLARE
    fail_count INTEGER;
BEGIN
    -- Só nos interessa erros de permissão (42501)
    IF NEW.error_message LIKE '%42501%' OR NEW.error_message LIKE '%permissão%' THEN
        
        SELECT count(*) INTO fail_count
        FROM public.profile_save_logs
        WHERE user_id = NEW.user_id
          AND created_at > now() - interval '10 minutes'
          AND (error_message LIKE '%42501%' OR error_message LIKE '%permissão%');

        -- Se houver mais de 5 falhas em 10 minutos, gera um alerta
        IF fail_count >= 5 THEN
            -- Evita duplicar alertas idênticos em janelas curtas
            IF NOT EXISTS (
                SELECT 1 FROM public.security_alerts 
                WHERE user_id = NEW.user_id 
                  AND reason = 'Múltiplas falhas de permissão (RLS)'
                  AND created_at > now() - interval '1 hour'
                  AND resolved = false
            ) THEN
                INSERT INTO public.security_alerts (user_id, reason, details)
                VALUES (
                    NEW.user_id, 
                    'Múltiplas falhas de permissão (RLS)', 
                    jsonb_build_object(
                        'fail_count', fail_count,
                        'last_error', NEW.error_message,
                        'context', NEW.context
                    )
                );
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Trigger para monitorar logs de falha
DROP TRIGGER IF EXISTS tr_check_security_threshold ON public.profile_save_logs;
CREATE TRIGGER tr_check_security_threshold
AFTER INSERT ON public.profile_save_logs
FOR EACH ROW EXECUTE FUNCTION public.check_security_threshold();
