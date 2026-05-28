-- Add status column to knowledge_articles
ALTER TABLE public.knowledge_articles ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'published';

-- Create knowledge_comments table
CREATE TABLE IF NOT EXISTS public.knowledge_comments (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    article_id UUID NOT NULL REFERENCES public.knowledge_articles(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id),
    content TEXT NOT NULL,
    is_suggestion BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Use GRANT to set permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_comments TO authenticated;
GRANT ALL ON public.knowledge_comments TO service_role;
GRANT SELECT ON public.knowledge_comments TO anon;

-- Enable RLS
ALTER TABLE public.knowledge_comments ENABLE ROW LEVEL SECURITY;

-- Create policies for user access
CREATE POLICY "Anyone can view comments" 
ON public.knowledge_comments 
FOR SELECT 
USING (true);

CREATE POLICY "Users can create comments" 
ON public.knowledge_comments 
FOR INSERT 
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own comments" 
ON public.knowledge_comments 
FOR UPDATE 
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own comments" 
ON public.knowledge_comments 
FOR DELETE 
USING (auth.uid() = user_id);

-- Create trigger for automatic timestamp updates
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_knowledge_comments_updated_at') THEN
        CREATE TRIGGER update_knowledge_comments_updated_at
        BEFORE UPDATE ON public.knowledge_comments
        FOR EACH ROW
        EXECUTE FUNCTION public.update_updated_at_column();
    END IF;
END $$;