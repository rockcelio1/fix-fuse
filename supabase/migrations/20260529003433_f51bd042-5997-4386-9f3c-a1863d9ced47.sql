-- Adjust email_send_log table to match requirements
ALTER TABLE public.email_send_log 
ADD COLUMN IF NOT EXISTS email_to TEXT,
ADD COLUMN IF NOT EXISTS subject TEXT,
ADD COLUMN IF NOT EXISTS provider TEXT DEFAULT 'lovable_emails',
ADD COLUMN IF NOT EXISTS context TEXT,
ADD COLUMN IF NOT EXISTS related_user_id UUID REFERENCES auth.users(id),
ADD COLUMN IF NOT EXISTS related_ticket_id UUID,
ADD COLUMN IF NOT EXISTS sent_at TIMESTAMP WITH TIME ZONE;

-- Ensure statuses are consistent with requirements
-- Status can be: pending, sent, failed, queued, rate_limited, dlq

-- Create verification_codes table for registration and password recovery
CREATE TABLE IF NOT EXISTS public.verification_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id),
    email TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    type TEXT NOT NULL, -- 'signup', 'recovery'
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    last_sent_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Grant access to tables
GRANT ALL ON public.email_send_log TO authenticated, service_role;
GRANT ALL ON public.verification_codes TO service_role;
GRANT SELECT ON public.email_send_log TO authenticated;

-- Enable RLS
ALTER TABLE public.email_send_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_codes ENABLE ROW LEVEL SECURITY;

-- Policies for email_send_log
CREATE POLICY "Users can view their own email logs" ON public.email_send_log
    FOR SELECT USING (auth.uid() = related_user_id);

CREATE POLICY "Admins can view all email logs" ON public.email_send_log
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.profiles 
            WHERE id = auth.uid() AND role IN ('admin', 'manager')
        )
    );

-- Verification codes are only handled by service role (Edge Functions)
-- But we can add a policy for safety
CREATE POLICY "Service role only" ON public.verification_codes
    FOR ALL USING (false) WITH CHECK (false);
