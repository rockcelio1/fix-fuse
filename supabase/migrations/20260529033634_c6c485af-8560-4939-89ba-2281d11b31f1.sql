-- Create table for AI chat logs
CREATE TABLE public.ai_chat_logs (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id),
    user_message TEXT NOT NULL,
    ai_response TEXT NOT NULL,
    system_prompt TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Use GRANT to set permissions
GRANT SELECT, INSERT ON public.ai_chat_logs TO authenticated;
GRANT ALL ON public.ai_chat_logs TO service_role;

-- Enable RLS
ALTER TABLE public.ai_chat_logs ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Users can view their own AI chat logs" 
ON public.ai_chat_logs 
FOR SELECT 
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own AI chat logs" 
ON public.ai_chat_logs 
FOR INSERT 
WITH CHECK (auth.uid() = user_id OR user_id IS NULL);

-- Fix ticket_subjects permission issue: Allow anyone to insert subjects
-- This prevents the "CONCLUIR E ABRIR" button from failing for non-admin users
-- who are trying to upsert a subject during ticket creation.
DROP POLICY IF EXISTS "Anyone can insert subjects" ON public.ticket_subjects;
CREATE POLICY "Anyone can insert subjects" 
ON public.ticket_subjects 
FOR INSERT 
WITH CHECK (auth.role() = 'authenticated');

-- Also allow update for subjects if they already exist? 
-- Let's keep it simple: if insert fails because of conflict, it's fine.
-- But the code uses upsert which is INSERT ... ON CONFLICT DO UPDATE.
-- So we need UPDATE permission too if we want upsert to work fully.
-- However, we don't want users changing existing subjects.
-- So we'll change the code to use maybeSingle + insert if not exists.

-- Add index for performance
CREATE INDEX idx_ai_chat_logs_user_id ON public.ai_chat_logs(user_id);
CREATE INDEX idx_ai_chat_logs_created_at ON public.ai_chat_logs(created_at);
