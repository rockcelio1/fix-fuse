ALTER TABLE public.ticket_attachments
  ADD COLUMN IF NOT EXISTS comment_id UUID REFERENCES public.ticket_comments(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_ticket_attachments_comment_id
  ON public.ticket_attachments(comment_id);