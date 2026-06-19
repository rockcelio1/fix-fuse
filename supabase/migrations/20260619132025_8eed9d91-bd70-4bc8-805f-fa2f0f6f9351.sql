
CREATE TABLE public.new_ticket_warning_views (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  view_number INTEGER NOT NULL,
  acknowledged_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  user_agent TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_new_ticket_warning_views_user ON public.new_ticket_warning_views(user_id, acknowledged_at DESC);

GRANT SELECT, INSERT ON public.new_ticket_warning_views TO authenticated;
GRANT ALL ON public.new_ticket_warning_views TO service_role;

ALTER TABLE public.new_ticket_warning_views ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own warning reads"
  ON public.new_ticket_warning_views
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can log their own warning reads"
  ON public.new_ticket_warning_views
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all warning reads"
  ON public.new_ticket_warning_views
  FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'::app_role));
