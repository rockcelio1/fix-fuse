-- Create table for email sending logs
CREATE TABLE IF NOT EXISTS public.email_send_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email_to TEXT NOT NULL,
    subject TEXT NOT NULL,
    status TEXT NOT NULL, -- 'success' or 'error'
    error_message TEXT,
    sent_by UUID REFERENCES auth.users(id),
    context TEXT, -- 'test', 'verification', 'ticket_notification', etc.
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Grant access
GRANT SELECT, INSERT ON public.email_send_logs TO authenticated;
GRANT ALL ON public.email_send_logs TO service_role;

-- Enable RLS
ALTER TABLE public.email_send_logs ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Admins can view all email logs" 
ON public.email_send_logs 
FOR SELECT 
USING (
    EXISTS (
        SELECT 1 FROM public.user_roles 
        WHERE user_id = auth.uid() 
        AND role = 'administrador'
    )
    OR 
    EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
        AND email = 'cpd@facom.com.br'
    )
);

CREATE POLICY "Service role can insert and view all" 
ON public.email_send_logs 
FOR ALL 
TO service_role 
USING (true) 
WITH CHECK (true);
