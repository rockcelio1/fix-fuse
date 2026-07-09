
CREATE TABLE IF NOT EXISTS public.rate_limits (
  bucket        TEXT        NOT NULL,
  key           TEXT        NOT NULL,
  window_start  BIGINT      NOT NULL,
  hits          INTEGER     NOT NULL DEFAULT 0,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (bucket, key, window_start)
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_updated ON public.rate_limits(updated_at);

GRANT ALL ON public.rate_limits TO service_role;

ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.rate_limit_hit(
  _bucket         TEXT,
  _key            TEXT,
  _window_seconds INTEGER
) RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _window_start BIGINT;
  _hits         INTEGER;
BEGIN
  IF _bucket IS NULL OR _key IS NULL OR _window_seconds IS NULL OR _window_seconds <= 0 THEN
    RAISE EXCEPTION 'rate_limit_hit: parametros invalidos';
  END IF;

  _window_start := (EXTRACT(EPOCH FROM now())::BIGINT / _window_seconds) * _window_seconds;

  INSERT INTO public.rate_limits (bucket, key, window_start, hits, updated_at)
  VALUES (_bucket, _key, _window_start, 1, now())
  ON CONFLICT (bucket, key, window_start)
  DO UPDATE SET hits = public.rate_limits.hits + 1, updated_at = now()
  RETURNING hits INTO _hits;

  DELETE FROM public.rate_limits
   WHERE bucket = _bucket
     AND key = _key
     AND window_start < _window_start;

  RETURN _hits;
END;
$$;

REVOKE ALL ON FUNCTION public.rate_limit_hit(TEXT, TEXT, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rate_limit_hit(TEXT, TEXT, INTEGER) TO service_role;

DO $$
DECLARE
  _fid UUID;
BEGIN
  SELECT id INTO _fid FROM public.security_audit_findings WHERE finding_code = 'SEC-007' LIMIT 1;
  IF _fid IS NOT NULL THEN
    UPDATE public.security_audit_findings
       SET status = 'in_progress',
           evidence = 'Tabela public.rate_limits + funcao rate_limit_hit criadas. Helper _shared/rate-limit.ts aplicado em send-email, chat-with-ai e export-system.',
           updated_at = now()
     WHERE id = _fid;

    INSERT INTO public.security_audit_remediation_logs (finding_id, action, old_status, new_status, files_changed, notes)
    VALUES (
      _fid,
      'rate_limit_implemented',
      'open',
      'in_progress',
      ARRAY[
        'supabase/functions/_shared/rate-limit.ts',
        'supabase/functions/send-email/index.ts',
        'supabase/functions/chat-with-ai/index.ts',
        'supabase/functions/export-system/index.ts'
      ],
      'Etapa 3B: rate limit por user_id (autenticado) ou IP (X-Forwarded-For) via RPC atomica em janela fixa.'
    );
  END IF;
END $$;
