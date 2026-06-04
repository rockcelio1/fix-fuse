-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Profiles adjustment
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS can_edit_credentials BOOLEAN DEFAULT false;

-- 2. Credential Entries
CREATE TABLE IF NOT EXISTS public.credential_entries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT,
    access_address TEXT,
    device_username TEXT,
    encrypted_password TEXT,
    notes TEXT,
    created_by UUID REFERENCES public.profiles(id),
    updated_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Credential Versions
CREATE TABLE IF NOT EXISTS public.credential_versions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    credential_entry_id UUID REFERENCES public.credential_entries(id) ON DELETE CASCADE,
    encrypted_password TEXT NOT NULL,
    changed_by UUID REFERENCES public.profiles(id),
    change_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. Adapt Audit Logs
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS success BOOLEAN DEFAULT true;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS credential_entry_id UUID;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS ip_address TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS user_agent TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS user_email TEXT;

-- 5. Adapt Notifications
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS credential_entry_id UUID REFERENCES public.credential_entries(id) ON DELETE CASCADE;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS message TEXT; -- Body is body, but prompt asks for message

-- 6. Adapt Email Queue
ALTER TABLE public.email_queue ADD COLUMN IF NOT EXISTS notification_type TEXT;
ALTER TABLE public.email_queue ADD COLUMN IF NOT EXISTS credential_entry_id UUID REFERENCES public.credential_entries(id) ON DELETE CASCADE;
ALTER TABLE public.email_queue ADD COLUMN IF NOT EXISTS error_message TEXT; -- last_error is there, but prompt asks for error_message

-- GRANTS
GRANT ALL ON public.credential_entries TO authenticated, service_role;
GRANT ALL ON public.credential_versions TO authenticated, service_role;
GRANT ALL ON public.audit_logs TO authenticated, service_role;
GRANT ALL ON public.notifications TO authenticated, service_role;
GRANT ALL ON public.email_queue TO authenticated, service_role;
GRANT ALL ON public.profiles TO authenticated, service_role;

-- RLS
ALTER TABLE public.credential_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credential_versions ENABLE ROW LEVEL SECURITY;

-- Policies for Entries
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Auth users can view cofre entries') THEN
        CREATE POLICY "Auth users can view cofre entries" ON public.credential_entries FOR SELECT USING (
            auth.uid() IS NOT NULL AND 
            EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_active = true)
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Admins can insert cofre entries') THEN
        CREATE POLICY "Admins can insert cofre entries" ON public.credential_entries FOR INSERT WITH CHECK (
            EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin' AND p.is_active = true)
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Authorized users can update cofre entries') THEN
        CREATE POLICY "Authorized users can update cofre entries" ON public.credential_entries FOR UPDATE USING (
            EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND (p.role = 'admin' OR p.can_edit_credentials = true) AND p.is_active = true)
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Admins can delete cofre entries') THEN
        CREATE POLICY "Admins can delete cofre entries" ON public.credential_entries FOR DELETE USING (
            EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin' AND p.is_active = true)
        );
    END IF;
END $$;

-- Policies for Versions
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Auth users can view cofre history') THEN
        CREATE POLICY "Auth users can view cofre history" ON public.credential_versions FOR SELECT USING (
            auth.uid() IS NOT NULL AND 
            EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_active = true)
        );
    END IF;
END $$;

-- Triggers
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_credential_entries_updated_at ON public.credential_entries;
CREATE TRIGGER update_credential_entries_updated_at BEFORE UPDATE ON public.credential_entries FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
