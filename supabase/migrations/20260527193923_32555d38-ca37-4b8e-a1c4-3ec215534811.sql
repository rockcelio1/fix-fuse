-- Update profiles table
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS phone TEXT,
ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS email_confirmed BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS email_confirmed_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP WITH TIME ZONE;

-- Create email_verification_codes table
CREATE TABLE IF NOT EXISTS public.email_verification_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    used BOOLEAN DEFAULT false,
    used_at TIMESTAMP WITH TIME ZONE,
    attempts INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create user_audit_logs table
CREATE TABLE IF NOT EXISTS public.user_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    description TEXT,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.email_verification_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_audit_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies for email_verification_codes
-- Only service_role should manage these directly normally, but we might need some for authenticated if used in Edge Functions with user token
CREATE POLICY "Service role can do everything on verification codes" 
ON public.email_verification_codes FOR ALL TO service_role USING (true);

-- RLS Policies for user_audit_logs
CREATE POLICY "Admins can view all audit logs" 
ON public.user_audit_logs FOR SELECT TO authenticated 
USING (
    EXISTS (
        SELECT 1 FROM public.user_roles 
        WHERE user_id = auth.uid() 
        AND role = 'administrador'
    )
);

CREATE POLICY "Users can view their own audit logs" 
ON public.user_audit_logs FOR SELECT TO authenticated 
USING (user_id = auth.uid());

-- Update handle_new_user function to handle the new fields
CREATE OR REPLACE FUNCTION public.handle_new_user() 
RETURNS trigger AS $$
DECLARE
    default_role public.app_role := 'solicitante';
    user_full_name TEXT;
BEGIN
    user_full_name := COALESCE(new.raw_user_meta_data->>'full_name', new.email);

    -- Create profile with pending status
    INSERT INTO public.profiles (id, email, full_name, phone, status, email_confirmed, updated_at)
    VALUES (
        new.id, 
        new.email, 
        user_full_name, 
        new.raw_user_meta_data->>'phone', 
        'pending', 
        false, 
        now()
    );

    -- Create role entry
    INSERT INTO public.user_roles (user_id, role)
    VALUES (new.id, default_role);

    -- Log action
    INSERT INTO public.user_audit_logs (user_id, action, description)
    VALUES (new.id, 'user_created', 'Cadastro inicial do usuário realizado.');

    RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant permissions
GRANT ALL ON public.email_verification_codes TO service_role;
GRANT ALL ON public.user_audit_logs TO service_role;
GRANT SELECT ON public.user_audit_logs TO authenticated;
GRANT INSERT ON public.user_audit_logs TO authenticated;
