
DO $$
DECLARE _fid UUID;
BEGIN
  SELECT id INTO _fid FROM public.security_audit_findings WHERE finding_code = 'SEC-005' LIMIT 1;
  IF _fid IS NOT NULL THEN
    UPDATE public.security_audit_findings
       SET status = 'in_progress',
           evidence = 'Helper _shared/hmac.ts (HMAC-SHA256 constant-time, janela 300s) disponivel. send-email verifica assinatura X-Signature quando EDGE_HMAC_SECRET esta configurado. auth-email-hook ja usa verifyWebhookRequest do Lovable.',
           updated_at = now()
     WHERE id = _fid;

    INSERT INTO public.security_audit_remediation_logs (finding_id, action, old_status, new_status, files_changed, notes)
    VALUES (
      _fid,
      'hmac_optional_enabled',
      'open',
      'in_progress',
      ARRAY[
        'supabase/functions/_shared/hmac.ts',
        'supabase/functions/send-email/index.ts'
      ],
      'Etapa 3C: HMAC opcional (ativa apenas quando EDGE_HMAC_SECRET esta setado, fail-safe para nao quebrar callers). auth-email-hook ja possui verificacao propria do Lovable.'
    );
  END IF;
END $$;
