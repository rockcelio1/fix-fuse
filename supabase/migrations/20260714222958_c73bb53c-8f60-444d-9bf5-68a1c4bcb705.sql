CREATE TABLE public.ticket_deeplink_audit (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ticket_id UUID NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  comment_id UUID NULL,
  source TEXT NOT NULL DEFAULT 'email',
  user_agent TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_tda_ticket ON public.ticket_deeplink_audit(ticket_id);
CREATE INDEX idx_tda_user ON public.ticket_deeplink_audit(user_id);
CREATE INDEX idx_tda_created ON public.ticket_deeplink_audit(created_at DESC);

GRANT SELECT, INSERT ON public.ticket_deeplink_audit TO authenticated;
GRANT ALL ON public.ticket_deeplink_audit TO service_role;

ALTER TABLE public.ticket_deeplink_audit ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users insert own deeplink audit"
ON public.ticket_deeplink_audit
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users view own deeplink audit"
ON public.ticket_deeplink_audit
FOR SELECT
TO authenticated
USING (
  auth.uid() = user_id
  OR public.has_role(auth.uid(), 'administrador')
  OR public.has_role(auth.uid(), 'coordenador')
);