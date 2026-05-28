-- Drop legacy SMTP tables
DROP TABLE IF EXISTS public.smtp_test_logs CASCADE;
DROP TABLE IF EXISTS public.smtp_settings CASCADE;

-- Update email_send_logs table
-- Ensure it has the required structure
CREATE TABLE IF NOT EXISTS public.email_send_logs (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    email_to TEXT NOT NULL,
    subject TEXT NOT NULL,
    status TEXT NOT NULL,
    provider TEXT NOT NULL DEFAULT 'lovable_emails',
    error_message TEXT,
    context TEXT,
    sent_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- If table existed, ensure provider column exists
DO $$ 
BEGIN 
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'email_send_logs' AND column_name = 'provider') THEN
        ALTER TABLE public.email_send_logs ADD COLUMN provider TEXT NOT NULL DEFAULT 'lovable_emails';
    END IF;
END $$;

-- Grant permissions
GRANT SELECT, INSERT ON public.email_send_logs TO authenticated;
GRANT ALL ON public.email_send_logs TO service_role;

-- Enable RLS
ALTER TABLE public.email_send_logs ENABLE ROW LEVEL SECURITY;

-- Policies for email_send_logs
CREATE POLICY "Admins can view email send logs" 
ON public.email_send_logs FOR SELECT 
USING (
    EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE profiles.id = auth.uid() 
        AND (profiles.role IN ('admin', 'administrador', 'administrator') OR profiles.email = 'cpd@facom.com.br')
    )
);

CREATE POLICY "Users can see their own test logs" 
ON public.email_send_logs FOR SELECT 
USING (sent_by = auth.uid());

CREATE POLICY "System can insert logs" 
ON public.email_send_logs FOR INSERT 
WITH CHECK (true);
