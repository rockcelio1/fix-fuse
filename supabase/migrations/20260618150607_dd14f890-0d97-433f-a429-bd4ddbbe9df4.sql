CREATE OR REPLACE FUNCTION public.pending_evaluations_count(p_user_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::int
  FROM public.tickets t
  LEFT JOIN public.ticket_evaluations e ON e.ticket_id = t.id
  WHERE t.user_id = p_user_id
    AND t.status IN ('resolvido','fechado')
    AND e.id IS NULL;
$$;

GRANT EXECUTE ON FUNCTION public.pending_evaluations_count(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.enforce_pending_evaluation_block()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_flag text;
  v_enabled boolean := true;
  v_pending int;
  v_is_staff boolean := false;
BEGIN
  SELECT (value)::text INTO v_flag
  FROM public.app_settings
  WHERE key = 'VITE_REQUIRE_RATING_BEFORE_NEW_TICKET'
  LIMIT 1;

  IF v_flag IS NOT NULL THEN
    v_enabled := v_flag IN ('true','"true"');
  END IF;

  IF NOT v_enabled THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = COALESCE(NEW.user_id, auth.uid())
      AND role IN ('admin','coordenador','tecnico')
  ) INTO v_is_staff;

  IF v_is_staff THEN
    RETURN NEW;
  END IF;

  v_pending := public.pending_evaluations_count(COALESCE(NEW.user_id, auth.uid()));

  IF v_pending > 0 THEN
    RAISE EXCEPTION 'pending_evaluations_block: você possui % chamado(s) aguardando avaliação. Avalie-os antes de abrir um novo chamado.', v_pending
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_pending_evaluation_block ON public.tickets;
CREATE TRIGGER trg_enforce_pending_evaluation_block
  BEFORE INSERT ON public.tickets
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_pending_evaluation_block();

CREATE OR REPLACE FUNCTION public.handle_ticket_closed_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_email text;
  v_user_name  text;
  v_tech_email text;
  v_tech_name  text;
  v_minutes    int;
  v_duration   text;
  v_base_url   text := 'https://chamado.facom.com.br';
  v_cta_url    text;
  v_subject    text;
  v_body       text;
  v_reason     text;
  v_number     text;
BEGIN
  IF NOT (NEW.status IN ('fechado','resolvido')
          AND (OLD.status IS DISTINCT FROM NEW.status)) THEN
    RETURN NEW;
  END IF;

  SELECT email, display_name INTO v_user_email, v_user_name
  FROM public.profiles WHERE id = NEW.user_id;

  IF NEW.assigned_to IS NOT NULL THEN
    SELECT email, display_name INTO v_tech_email, v_tech_name
    FROM public.profiles WHERE id = NEW.assigned_to;
  END IF;

  v_minutes := GREATEST(0, EXTRACT(EPOCH FROM (COALESCE(NEW.resolved_at, now()) - NEW.created_at))::int / 60);
  IF v_minutes < 60 THEN
    v_duration := v_minutes || ' min';
  ELSIF v_minutes < 1440 THEN
    v_duration := (v_minutes/60) || 'h ' || (v_minutes%60) || 'min';
  ELSE
    v_duration := (v_minutes/1440) || 'd ' || ((v_minutes%1440)/60) || 'h';
  END IF;

  v_reason := COALESCE(NULLIF(trim(NEW.closure_reason),''), 'Não informado');
  v_number := COALESCE(NEW.ticket_number::text, NEW.id::text);
  v_cta_url := v_base_url || '/chamados/' || NEW.id || '?avaliar=1';
  v_subject := 'Chamado #' || v_number || ' foi ' ||
               CASE WHEN NEW.status='fechado' THEN 'fechado' ELSE 'resolvido' END ||
               ' — avalie o atendimento';

  v_body :=
    '<div style="font-family:Inter,Arial,sans-serif;max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden">' ||
      '<div style="background:linear-gradient(135deg,#dc2626,#b91c1c);padding:24px 28px;color:#fff">' ||
        '<div style="font-size:12px;letter-spacing:.12em;text-transform:uppercase;opacity:.85">FACOM Service Desk</div>' ||
        '<div style="font-size:22px;font-weight:700;margin-top:6px">Chamado #' || v_number || ' encerrado</div>' ||
      '</div>' ||
      '<div style="background:#fef3c7;border-bottom:1px solid #fde68a;padding:14px 28px;color:#92400e;font-size:14px">' ||
        '<b>⚠ Avaliação obrigatória.</b> Antes de abrir um novo chamado, é necessário avaliar este atendimento.' ||
      '</div>' ||
      '<div style="padding:24px 28px;color:#111827;font-size:15px;line-height:1.55">' ||
        '<p style="margin:0 0 12px">Olá, <b>' || COALESCE(v_user_name,'Usuário') || '</b>.</p>' ||
        '<p style="margin:0 0 18px">Seu chamado foi encerrado pela equipe de suporte. Confira os detalhes abaixo:</p>' ||
        '<table style="width:100%;border-collapse:collapse;background:#f9fafb;border-radius:8px;overflow:hidden">' ||
          '<tr><td style="padding:10px 14px;color:#6b7280;width:170px">Número</td><td style="padding:10px 14px;font-weight:600">#' || v_number || '</td></tr>' ||
          '<tr><td style="padding:10px 14px;color:#6b7280;border-top:1px solid #e5e7eb">Título</td><td style="padding:10px 14px;border-top:1px solid #e5e7eb">' || COALESCE(NEW.title,'-') || '</td></tr>' ||
          '<tr><td style="padding:10px 14px;color:#6b7280;border-top:1px solid #e5e7eb">Status</td><td style="padding:10px 14px;border-top:1px solid #e5e7eb;text-transform:capitalize">' || NEW.status || '</td></tr>' ||
          '<tr><td style="padding:10px 14px;color:#6b7280;border-top:1px solid #e5e7eb">Tempo de atendimento</td><td style="padding:10px 14px;border-top:1px solid #e5e7eb">' || v_duration || '</td></tr>' ||
          '<tr><td style="padding:10px 14px;color:#6b7280;border-top:1px solid #e5e7eb">Técnico</td><td style="padding:10px 14px;border-top:1px solid #e5e7eb">' || COALESCE(v_tech_name,'Equipe FACOM') || '</td></tr>' ||
          '<tr><td style="padding:10px 14px;color:#6b7280;border-top:1px solid #e5e7eb">Motivo do fechamento</td><td style="padding:10px 14px;border-top:1px solid #e5e7eb">' || v_reason || '</td></tr>' ||
        '</table>' ||
        '<div style="text-align:center;margin:28px 0 8px">' ||
          '<a href="' || v_cta_url || '" style="display:inline-block;background:#dc2626;color:#fff;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:10px;font-size:15px">⭐ Avaliar agora</a>' ||
        '</div>' ||
        '<p style="text-align:center;color:#6b7280;font-size:13px;margin:8px 0 0">Leva menos de 30 segundos.</p>' ||
        '<p style="margin:24px 0 0;color:#6b7280;font-size:13px">Caso o problema persista, responda este chamado no sistema para solicitar reabertura.</p>' ||
      '</div>' ||
      '<div style="background:#f9fafb;padding:14px 28px;color:#6b7280;font-size:12px;border-top:1px solid #e5e7eb;text-align:center">' ||
        'FACOM F de Almeida Construções LTDA · Service Desk' ||
      '</div>' ||
    '</div>';

  IF v_user_email IS NOT NULL THEN
    PERFORM public.enqueue_email(jsonb_build_object(
      'to', v_user_email,
      'subject', v_subject,
      'html', v_body,
      'context', 'ticket_closed',
      'related_ticket_id', NEW.id,
      'related_user_id', NEW.user_id
    ));
  END IF;

  IF v_tech_email IS NOT NULL AND v_tech_email <> COALESCE(v_user_email,'') THEN
    PERFORM public.enqueue_email(jsonb_build_object(
      'to', v_tech_email,
      'subject', 'Chamado #' || v_number || ' foi encerrado',
      'html', v_body,
      'context', 'ticket_closed_tech',
      'related_ticket_id', NEW.id,
      'related_user_id', NEW.assigned_to
    ));
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_ticket_closed_notification ON public.tickets;
CREATE TRIGGER tr_ticket_closed_notification
  AFTER UPDATE OF status ON public.tickets
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_ticket_closed_notification();
