
-- 1) Reforço de backend: impedir abertura de chamado com avaliação pendente
CREATE OR REPLACE FUNCTION public.create_ticket_with_notification(
  p_title text,
  p_description text,
  p_category_id uuid,
  p_subcategory_id uuid,
  p_urgency text,
  p_impact text,
  p_user_id uuid,
  p_location text DEFAULT NULL::text,
  p_tried_solutions text DEFAULT NULL::text,
  p_requester_full_name text DEFAULT NULL::text,
  p_requester_job_title text DEFAULT NULL::text,
  p_requester_phone text DEFAULT NULL::text,
  p_client_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_ticket_id uuid;
    v_ticket_number text;
    v_effective_user_id uuid := auth.uid();
    v_existing_id uuid;
    v_existing_number text;
    v_pending_id uuid;
    v_pending_number text;
    v_require_eval boolean := true;
    v_flag text;
BEGIN
    IF v_effective_user_id IS NULL THEN
        RAISE EXCEPTION 'Usuário não autenticado.';
    END IF;

    IF p_user_id IS DISTINCT FROM v_effective_user_id AND NOT public.is_admin(v_effective_user_id) THEN
        RAISE EXCEPTION 'Não é permitido abrir chamado para outro usuário.';
    END IF;

    -- Idempotência por client_request_id (mantida)
    IF p_client_request_id IS NOT NULL THEN
        SELECT id, ticket_number
          INTO v_existing_id, v_existing_number
          FROM public.tickets
         WHERE user_id = p_user_id
           AND client_request_id = p_client_request_id
         LIMIT 1;

        IF v_existing_id IS NOT NULL THEN
            RETURN jsonb_build_object('id', v_existing_id, 'ticket_number', v_existing_number, 'deduplicated', true);
        END IF;
    END IF;

    -- Verifica flag global (permite desligar)
    SELECT value::text INTO v_flag
      FROM public.app_settings
     WHERE key = 'VITE_REQUIRE_RATING_BEFORE_NEW_TICKET'
     LIMIT 1;
    IF v_flag IS NOT NULL AND lower(trim(both '"' from v_flag)) = 'false' THEN
        v_require_eval := false;
    END IF;

    -- Bloqueia se o solicitante tiver chamados resolvidos/fechados sem avaliação.
    -- Admins não são bloqueados (podem abrir em nome de outros).
    IF v_require_eval AND NOT public.is_admin(v_effective_user_id) THEN
        SELECT t.id, t.ticket_number
          INTO v_pending_id, v_pending_number
          FROM public.tickets t
          LEFT JOIN public.ticket_evaluations e ON e.ticket_id = t.id
         WHERE t.user_id = p_user_id
           AND t.status IN ('resolvido'::public.ticket_status, 'fechado'::public.ticket_status)
           AND e.id IS NULL
         ORDER BY COALESCE(t.resolved_at, t.closed_at, t.updated_at) DESC
         LIMIT 1;

        IF v_pending_id IS NOT NULL THEN
            RAISE EXCEPTION 'AVALIACAO_PENDENTE: você precisa avaliar o chamado % antes de abrir um novo.', v_pending_number
                USING ERRCODE = 'P0001',
                      HINT = v_pending_id::text;
        END IF;
    END IF;

    INSERT INTO public.tickets (
        title, description, category_id, subcategory_id,
        priority, urgency, impact, user_id, opened_by_id,
        status, location, tried_solutions,
        requester_full_name, requester_job_title, requester_phone,
        client_request_id
    ) VALUES (
        p_title, p_description, p_category_id, p_subcategory_id,
        p_urgency::public.ticket_priority,
        p_urgency::public.ticket_urgency,
        p_impact::public.ticket_impact,
        p_user_id, v_effective_user_id,
        'novo'::public.ticket_status, p_location, p_tried_solutions,
        p_requester_full_name, p_requester_job_title, p_requester_phone,
        p_client_request_id
    )
    RETURNING id, ticket_number INTO v_ticket_id, v_ticket_number;

    RETURN jsonb_build_object('id', v_ticket_id, 'ticket_number', v_ticket_number);
EXCEPTION WHEN unique_violation THEN
    IF p_client_request_id IS NOT NULL THEN
        SELECT id, ticket_number
          INTO v_existing_id, v_existing_number
          FROM public.tickets
         WHERE user_id = p_user_id
           AND client_request_id = p_client_request_id
         LIMIT 1;
        IF v_existing_id IS NOT NULL THEN
            RETURN jsonb_build_object('id', v_existing_id, 'ticket_number', v_existing_number, 'deduplicated', true);
        END IF;
    END IF;
    RAISE;
END;
$function$;

-- 2) E-mail de mudança de status: adicionar botão "Avaliar chamado" + aviso quando resolvido/fechado
CREATE OR REPLACE FUNCTION public.handle_ticket_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_actor_id uuid;
  v_actor_name text;
  v_subject text;
  v_html text;
  v_text text;
  v_title text;
  v_number text;
  v_link text;
  v_eval_link text;
  v_status text;
  v_message text;
  v_changes text[] := ARRAY[]::text[];
  v_change_summary text;
  v_event_id text;
  v_eval_block text;
BEGIN
  v_actor_id := COALESCE(NEW.assigned_to, NEW.opened_by_id, NEW.user_id);
  v_number := COALESCE(NEW.ticket_number, NEW.id::text);
  v_title := COALESCE(NEW.title, 'Chamado');
  v_link := 'https://chamado.facom.com.br/chamados/' || NEW.id::text;
  v_eval_link := v_link || '?avaliar=1';

  -- Bloco reutilizável com aviso obrigatório + botões (Abrir / Avaliar)
  v_eval_block :=
    '<div style="background:#fff8e1;border:3px solid #f5a623;border-radius:10px;padding:18px;margin:20px 0;text-align:center">' ||
      '<p style="font-size:20px;font-weight:900;color:#b8860b;margin:0 0 6px;line-height:1.2">⚠️ AVALIAÇÃO OBRIGATÓRIA ⚠️</p>' ||
      '<p style="font-size:18px;font-weight:800;color:#b8860b;margin:0;line-height:1.3">Você só poderá abrir novo chamado APÓS avaliar este chamado!</p>' ||
    '</div>' ||
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:16px auto"><tr>' ||
      '<td align="center" style="padding-right:12px">' ||
        '<a href="' || v_link || '" style="display:inline-block;padding:12px 20px;background:#004a8d;color:#fff;text-decoration:none;border-radius:5px;font-weight:bold">Abrir chamado</a>' ||
      '</td>' ||
      '<td align="center" style="padding-right:8px">' ||
        '<a href="' || v_eval_link || '" style="display:inline-block;padding:12px 20px;background:#e53935;color:#fff;text-decoration:none;border-radius:5px;font-weight:900;box-shadow:0 4px 12px rgba(229,57,53,0.45)">⭐ AVALIAR CHAMADO</a>' ||
      '</td>' ||
      '<td align="left" valign="middle">' ||
        '<span style="font-size:34px;color:#e53935;font-weight:900;line-height:1;display:inline-block">⬅</span>' ||
        '<span style="font-size:13px;color:#e53935;font-weight:800;display:block;line-height:1">AVALIE AQUI</span>' ||
      '</td>' ||
    '</tr></table>';

  SELECT COALESCE(full_name, email) INTO v_actor_name
  FROM public.profiles
  WHERE id = v_actor_id;

  IF TG_OP = 'INSERT' THEN
    v_subject := '[Chamados FACOM] Chamado aberto #' || v_number;
    v_message := 'O chamado foi registrado com sucesso e será acompanhado pela equipe responsável.';
    v_html := '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #e5e7eb;border-radius:8px">' ||
      '<h2 style="color:#004a8d;margin:0 0 12px">Chamado aberto #' || public.escape_html(v_number) || '</h2>' ||
      '<p><b>Título:</b> ' || public.escape_html(v_title) || '</p>' ||
      '<p>' || public.escape_html(v_message) || '</p>' ||
      '<p><a href="' || v_link || '" style="display:inline-block;background:#004a8d;color:#fff;text-decoration:none;padding:10px 16px;border-radius:5px">Abrir chamado</a></p>' ||
      '<p style="font-size:12px;color:#666;margin-top:20px">Mensagem automática do FACOM Service Desk.</p></div>';
    v_text := 'Chamado aberto #' || v_number || E'\nTítulo: ' || v_title || E'\n' || v_message || E'\n' || v_link;

    PERFORM public.enqueue_ticket_notification_email(NEW.id, NEW.user_id, 'ticket_created', v_subject, v_html, v_text, 'created:' || NEW.id::text, true,
      jsonb_build_object('operation', 'insert'));

    BEGIN
      INSERT INTO public.in_app_notifications (user_id, title, content, type_id, related_id)
      VALUES (NEW.user_id, 'Chamado ' || v_number || ' aberto', 'Seu chamado "' || v_title || '" foi registrado.', 'ticket_created', NEW.id);
    EXCEPTION WHEN OTHERS THEN NULL;
    END;

    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to AND NEW.assigned_to IS NOT NULL THEN
      v_status := 'Atribuído';
      v_subject := '[Chamados FACOM] Chamado atribuído #' || v_number;
      v_message := 'O chamado foi atribuído ao responsável técnico.';
      v_html := '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #e5e7eb;border-radius:8px">' ||
        '<h2 style="color:#004a8d;margin:0 0 12px">Chamado atribuído #' || public.escape_html(v_number) || '</h2>' ||
        '<p><b>Título:</b> ' || public.escape_html(v_title) || '</p><p><b>Status:</b> ' || v_status || '</p>' ||
        '<p>' || public.escape_html(v_message) || '</p><p><a href="' || v_link || '" style="display:inline-block;background:#004a8d;color:#fff;text-decoration:none;padding:10px 16px;border-radius:5px">Abrir chamado</a></p>' ||
        '<p style="font-size:12px;color:#666;margin-top:20px">Mensagem automática do FACOM Service Desk.</p></div>';
      v_text := 'Chamado atribuído #' || v_number || E'\nTítulo: ' || v_title || E'\n' || v_message || E'\n' || v_link;
      PERFORM public.enqueue_ticket_notification_email(NEW.id, v_actor_id, 'ticket_assigned', v_subject, v_html, v_text, 'assigned:' || NEW.assigned_to::text, false,
        jsonb_build_object('operation', 'assigned', 'assigned_to', NEW.assigned_to));
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
      v_status := NEW.status::text;
      IF v_status IN ('resolvido','fechado') THEN
        IF v_status = 'resolvido' THEN
          v_subject := '[Chamados FACOM] Chamado resolvido #' || v_number;
          v_message := 'O chamado foi marcado como resolvido. Avalie o atendimento para que possamos melhorar continuamente.';
        ELSE
          v_subject := '[Chamados FACOM] Chamado fechado #' || v_number;
          v_message := 'O chamado foi fechado pelo administrador. Sua avaliação é obrigatória para abrir um novo chamado.';
        END IF;

        RAISE LOG '[ticket-notification] status=% ticket=% eval_link=%', v_status, v_number, v_eval_link;

        v_html := '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #e5e7eb;border-radius:8px">' ||
          '<h2 style="color:' || CASE WHEN v_status='resolvido' THEN '#15803d' ELSE '#004a8d' END || ';margin:0 0 12px">' ||
            CASE WHEN v_status='resolvido' THEN 'Chamado resolvido #' ELSE 'Chamado fechado #' END || public.escape_html(v_number) ||
          '</h2>' ||
          '<p><b>Título:</b> ' || public.escape_html(v_title) || '</p>' ||
          '<p><b>Status:</b> ' || public.escape_html(v_status) || '</p>' ||
          '<p>' || public.escape_html(v_message) || '</p>' ||
          CASE WHEN COALESCE(NEW.solution, '') <> ''
               THEN '<div style="background:#f0fdf4;border-left:4px solid #15803d;padding:12px;margin:12px 0;white-space:pre-wrap"><b>Solução:</b><br>' || public.escape_html(NEW.solution) || '</div>'
               ELSE '' END ||
          v_eval_block ||
          '<p style="font-size:12px;color:#666;margin-top:20px">Mensagem automática do FACOM Service Desk.</p></div>';
        v_text := CASE WHEN v_status='resolvido' THEN 'Chamado resolvido #' ELSE 'Chamado fechado #' END || v_number ||
          E'\nTítulo: ' || v_title || E'\n' || v_message ||
          E'\n\nAVALIAÇÃO OBRIGATÓRIA: você só poderá abrir um novo chamado após avaliar este chamado.' ||
          E'\nAvaliar: ' || v_eval_link ||
          E'\nAbrir chamado: ' || v_link;

        PERFORM public.enqueue_ticket_notification_email(
          NEW.id, v_actor_id,
          CASE WHEN v_status='resolvido' THEN 'ticket_resolved' ELSE 'ticket_closed' END,
          v_subject, v_html, v_text,
          v_status || ':' || COALESCE(NEW.resolved_at::text, NEW.closed_at::text, now()::text),
          false,
          jsonb_build_object('operation', 'status_change', 'status', v_status, 'eval_link', v_eval_link, 'has_eval_button', true)
        );
      ELSE
        v_subject := '[Chamados FACOM] Atualização no chamado #' || v_number;
        v_message := 'O status do chamado foi alterado para: ' || v_status || '.';
        PERFORM public.enqueue_ticket_notification_email(
          NEW.id, v_actor_id, 'ticket_updated', v_subject,
          '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #e5e7eb;border-radius:8px"><h2 style="color:#004a8d;margin:0 0 12px">Atualização no chamado #' || public.escape_html(v_number) || '</h2><p><b>Título:</b> ' || public.escape_html(v_title) || '</p><p><b>Status:</b> ' || public.escape_html(v_status) || '</p><p>' || public.escape_html(v_message) || '</p><p><a href="' || v_link || '" style="display:inline-block;background:#004a8d;color:#fff;text-decoration:none;padding:10px 16px;border-radius:5px">Abrir chamado</a></p><p style="font-size:12px;color:#666;margin-top:20px">Mensagem automática do FACOM Service Desk.</p></div>',
          'Atualização no chamado #' || v_number || E'\nTítulo: ' || v_title || E'\nStatus: ' || v_status || E'\n' || v_link,
          'status:' || v_status,
          false,
          jsonb_build_object('operation', 'status_change', 'status', v_status)
        );
      END IF;
    ELSIF NEW.atendimento_procedimentos IS DISTINCT FROM OLD.atendimento_procedimentos AND COALESCE(NEW.atendimento_procedimentos, '') <> '' THEN
      v_subject := '[Chamados FACOM] Procedimentos atualizados #' || v_number;
      v_message := 'Os procedimentos de atendimento do chamado foram atualizados.';
      PERFORM public.enqueue_ticket_notification_email(
        NEW.id, v_actor_id, 'ticket_updated', v_subject,
        '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #e5e7eb;border-radius:8px"><h2 style="color:#004a8d;margin:0 0 12px">Procedimentos atualizados #' || public.escape_html(v_number) || '</h2><p><b>Título:</b> ' || public.escape_html(v_title) || '</p><p>' || public.escape_html(v_message) || '</p><div style="background:#f8fafc;border-left:4px solid #004a8d;padding:12px;margin:12px 0;white-space:pre-wrap">' || public.escape_html(NEW.atendimento_procedimentos) || '</div><p><a href="' || v_link || '" style="display:inline-block;background:#004a8d;color:#fff;text-decoration:none;padding:10px 16px;border-radius:5px">Abrir chamado</a></p><p style="font-size:12px;color:#666;margin-top:20px">Mensagem automática do FACOM Service Desk.</p></div>',
        'Procedimentos atualizados #' || v_number || E'\nTítulo: ' || v_title || E'\n' || COALESCE(NEW.atendimento_procedimentos, '') || E'\n' || v_link,
        'procedures:' || COALESCE(md5(NEW.atendimento_procedimentos), ''),
        false,
        jsonb_build_object('operation', 'procedures_updated')
      );
    ELSE
      IF NEW.title IS DISTINCT FROM OLD.title THEN v_changes := array_append(v_changes, 'título'); END IF;
      IF NEW.description IS DISTINCT FROM OLD.description THEN v_changes := array_append(v_changes, 'descrição'); END IF;
      IF NEW.category_id IS DISTINCT FROM OLD.category_id THEN v_changes := array_append(v_changes, 'categoria'); END IF;
      IF NEW.subcategory_id IS DISTINCT FROM OLD.subcategory_id THEN v_changes := array_append(v_changes, 'subcategoria'); END IF;
      IF NEW.priority IS DISTINCT FROM OLD.priority THEN v_changes := array_append(v_changes, 'prioridade'); END IF;
      IF NEW.urgency IS DISTINCT FROM OLD.urgency THEN v_changes := array_append(v_changes, 'urgência'); END IF;
      IF NEW.impact IS DISTINCT FROM OLD.impact THEN v_changes := array_append(v_changes, 'impacto'); END IF;
      IF NEW.location IS DISTINCT FROM OLD.location THEN v_changes := array_append(v_changes, 'local'); END IF;
      IF NEW.tried_solutions IS DISTINCT FROM OLD.tried_solutions THEN v_changes := array_append(v_changes, 'soluções tentadas'); END IF;
      IF NEW.solution IS DISTINCT FROM OLD.solution AND COALESCE(NEW.solution, '') <> '' THEN v_changes := array_append(v_changes, 'solução'); END IF;
      IF NEW.tech_opinion IS DISTINCT FROM OLD.tech_opinion AND COALESCE(NEW.tech_opinion, '') <> '' THEN v_changes := array_append(v_changes, 'parecer técnico'); END IF;

      IF array_length(v_changes, 1) IS NOT NULL THEN
        v_change_summary := array_to_string(v_changes, ', ');
        v_subject := '[Chamados FACOM] Chamado alterado #' || v_number;
        v_message := 'O chamado recebeu alteração em: ' || v_change_summary || '.';
        v_event_id := 'fields:' || md5(coalesce(NEW.updated_at::text, now()::text) || ':' || v_change_summary || ':' || NEW.id::text);
        PERFORM public.enqueue_ticket_notification_email(
          NEW.id, v_actor_id, 'ticket_updated', v_subject,
          '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #e5e7eb;border-radius:8px"><h2 style="color:#004a8d;margin:0 0 12px">Chamado alterado #' || public.escape_html(v_number) || '</h2><p><b>Título:</b> ' || public.escape_html(v_title) || '</p><p>' || public.escape_html(v_message) || '</p><p><a href="' || v_link || '" style="display:inline-block;background:#004a8d;color:#fff;text-decoration:none;padding:10px 16px;border-radius:5px">Abrir chamado</a></p><p style="font-size:12px;color:#666;margin-top:20px">Mensagem automática do FACOM Service Desk.</p></div>',
          'Chamado alterado #' || v_number || E'\nTítulo: ' || v_title || E'\n' || v_message || E'\n' || v_link,
          v_event_id,
          false,
          jsonb_build_object('operation', 'fields_updated', 'fields', v_changes)
        );
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
