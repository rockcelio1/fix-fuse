
DO $$
DECLARE _fid UUID;
BEGIN
  -- SEC-008 SSRF OneDrive
  SELECT id INTO _fid FROM public.security_audit_findings WHERE finding_code = 'SEC-008' LIMIT 1;
  IF _fid IS NOT NULL THEN
    UPDATE public.security_audit_findings
       SET status = 'in_progress',
           evidence = 'Novo _shared/http-guard.ts (assertAllowedOutboundUrl+safeFetch) valida host (connector-gateway.lovable.dev, graph.microsoft.com, login.microsoftonline.com) e protocolo https. Aplicado em onedrive-upload, onedrive-download, onedrive-retry-worker e onedrive-verify.',
           updated_at = now()
     WHERE id = _fid;
    INSERT INTO public.security_audit_remediation_logs (finding_id, action, old_status, new_status, files_changed, notes)
    VALUES (_fid, 'ssrf_allowlist', 'open', 'in_progress',
      ARRAY['supabase/functions/_shared/http-guard.ts','supabase/functions/onedrive-upload/index.ts','supabase/functions/onedrive-download/index.ts','supabase/functions/onedrive-retry-worker/index.ts','supabase/functions/onedrive-verify/index.ts'],
      'Etapa 4: defesa em profundidade contra SSRF via allowlist estrita de hosts.');
  END IF;

  -- SEC-009 Magic bytes
  SELECT id INTO _fid FROM public.security_audit_findings WHERE finding_code = 'SEC-009' LIMIT 1;
  IF _fid IS NOT NULL THEN
    UPDATE public.security_audit_findings
       SET status = 'in_progress',
           evidence = 'src/lib/security/magic-bytes.ts valida assinatura binaria (JPEG/PNG/GIF/WEBP/PDF/ZIP-Office). Aplicado em src/routes/tickets/new.tsx e src/services/comment-attachments.service.ts. Antivirus/quarentena continua P2 pendente.',
           updated_at = now()
     WHERE id = _fid;
    INSERT INTO public.security_audit_remediation_logs (finding_id, action, old_status, new_status, files_changed, notes)
    VALUES (_fid, 'magic_bytes_client_side', 'open', 'in_progress',
      ARRAY['src/lib/security/magic-bytes.ts','src/routes/tickets/new.tsx','src/services/comment-attachments.service.ts'],
      'Etapa 4: validacao de assinatura binaria no cliente. Verificacao no servidor + AV/quarentena ficam para proxima onda.');
  END IF;

  -- SEC-012 Export audit trail (parcial - export-system ja usa maintenance_audit_log)
  SELECT id INTO _fid FROM public.security_audit_findings WHERE finding_code = 'SEC-012' LIMIT 1;
  IF _fid IS NOT NULL THEN
    UPDATE public.security_audit_findings
       SET status = 'in_progress',
           evidence = 'export-system ja registra em maintenance_audit_log (operation, correlation_id, initiated_by, params, status). Exports CSV do admin ainda pendentes de trilha unificada.',
           updated_at = now()
     WHERE id = _fid;
    INSERT INTO public.security_audit_remediation_logs (finding_id, action, old_status, new_status, files_changed, notes)
    VALUES (_fid, 'export_audit_partial', 'open', 'in_progress', NULL,
      'Etapa 4: export-system ja audita. Falta trilha para exports CSV do admin (SEC-012 continua parcial).');
  END IF;

  -- SEC-015 jsonError sem stack
  SELECT id INTO _fid FROM public.security_audit_findings WHERE finding_code = 'SEC-015' LIMIT 1;
  IF _fid IS NOT NULL THEN
    UPDATE public.security_audit_findings
       SET status = 'fixed',
           evidence = '_shared/http.ts scrubExtra remove stack/cause/raw/body/detail/details/trace/sql/query/hint antes de responder ao cliente. Stacks continuam nos logs internos.',
           updated_at = now()
     WHERE id = _fid;
    INSERT INTO public.security_audit_remediation_logs (finding_id, action, old_status, new_status, files_changed, notes)
    VALUES (_fid, 'jsonerror_scrub', 'open', 'fixed',
      ARRAY['supabase/functions/_shared/http.ts'],
      'Etapa 4: jsonError agora limpa campos sensiveis do payload antes de responder.');
  END IF;
END $$;
