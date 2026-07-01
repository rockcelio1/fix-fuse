
CREATE OR REPLACE FUNCTION public.handle_ticket_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  v_is_reopen boolean;
BEGIN
  v_actor_id := COALESCE(NEW.assigned_to, NEW.opened_by_id, NEW.user_id);
  v_number := COALESCE(NEW.ticket_number, NEW.id::text);
  v_title := COALESCE(NEW.title, 'Chamado');
  v_link := 'https://chamado.facom.com.br/chamados/' || NEW.id::text;
  v_eval_link := v_link || '?avaliar=1';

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

  SELECT COALESCE(full_name, email) INTO v_actor_name FROM public.profiles WHERE id = v_actor_id;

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
    EXCEPTION WHEN OTHERS THEN NULL; END;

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
      v_is_reopen := (OLD.status IN ('resolvido','fechado') AND NEW.status NOT IN ('resolvido','fechado'));

      IF v_is_reopen THEN
        v_subject := '[Chamados FACOM] Chamado reaberto #' || v_number;
        v_message := 'O chamado foi reaberto e voltou para atendimento. Todos os envolvidos foram notificados.';
        v_html := '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #f59e0b;border-radius:8px;background:#fffbeb">' ||
          '<h2 style="color:#b45309;margin:0 0 12px">🔄 Chamado reaberto #' || public.escape_html(v_number) || '</h2>' ||
          '<p><b>Título:</b> ' || public.escape_html(v_title) || '</p>' ||
          '<p><b>Status anterior:</b> ' || public.escape_html(OLD.status::text) || ' &rarr; <b>Novo status:</b> ' || public.escape_html(v_status) || '</p>' ||
          '<p>' || public.escape_html(v_message) || '</p>' ||
          '<p><a href="' || v_link || '" style="display:inline-block;background:#b45309;color:#fff;text-decoration:none;padding:10px 16px;border-radius:5px">Abrir chamado</a></p>' ||
          '<p style="font-size:12px;color:#666;margin-top:20px">Mensagem automática do FACOM Service Desk.</p></div>';
        v_text := 'Chamado reaberto #' || v_number || E'\nTítulo: ' || v_title || E'\n' || v_message || E'\n' || v_link;
        PERFORM public.enqueue_ticket_notification_email(
          NEW.id, v_actor_id, 'ticket_reopened', v_subject, v_html, v_text,
          'reopened:' || COALESCE(NEW.updated_at::text, now()::text),
          true,
          jsonb_build_object('operation', 'reopened', 'previous_status', OLD.status, 'new_status', v_status)
        );

        BEGIN
          INSERT INTO public.in_app_notifications (user_id, title, content, type_id, related_id)
          SELECT r.user_id, 'Chamado ' || v_number || ' reaberto', 'O chamado "' || v_title || '" foi reaberto.', 'ticket_reopened', NEW.id
          FROM public.get_ticket_notification_recipients(NEW.id, v_actor_id, true) r;
        EXCEPTION WHEN OTHERS THEN NULL; END;

      ELSIF v_status IN ('resolvido','fechado') THEN
        IF v_status = 'resolvido' THEN
          v_subject := '[Chamados FACOM] Chamado resolvido #' || v_number;
          v_message := 'O chamado foi marcado como resolvido. Avalie o atendimento para que possamos melhorar continuamente.';
        ELSE
          v_subject := '[Chamados FACOM] Chamado fechado #' || v_number;
          v_message := 'O chamado foi fechado pelo administrador. Sua avaliação é obrigatória para abrir um novo chamado.';
        END IF;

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

        BEGIN
          INSERT INTO public.in_app_notifications (user_id, title, content, type_id, related_id)
          SELECT r.user_id,
                 'Chamado ' || v_number || ' alterado',
                 'Alterações em: ' || v_change_summary,
                 'ticket_updated', NEW.id
          FROM public.get_ticket_notification_recipients(NEW.id, v_actor_id, false) r;
        EXCEPTION WHEN OTHERS THEN NULL; END;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.handle_ticket_delete_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_number text;
  v_title text;
  v_actor_id uuid;
  v_subject text;
  v_html text;
  v_text text;
BEGIN
  v_number := COALESCE(OLD.ticket_number, OLD.id::text);
  v_title := COALESCE(OLD.title, 'Chamado');
  v_actor_id := COALESCE(auth.uid(), OLD.assigned_to, OLD.opened_by_id, OLD.user_id);

  v_subject := '[Chamados FACOM] Chamado excluído #' || v_number;
  v_html := '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:2px solid #dc2626;border-radius:8px;background:#fef2f2">' ||
    '<h2 style="color:#b91c1c;margin:0 0 12px">🗑️ Chamado excluído #' || public.escape_html(v_number) || '</h2>' ||
    '<p><b>Título:</b> ' || public.escape_html(v_title) || '</p>' ||
    '<p>Este chamado foi excluído do sistema. Se acredita que houve um engano, entre em contato com o administrador.</p>' ||
    '<p style="font-size:12px;color:#666;margin-top:20px">Mensagem automática do FACOM Service Desk.</p></div>';
  v_text := 'Chamado excluído #' || v_number || E'\nTítulo: ' || v_title ||
    E'\nSe acredita que houve um engano, entre em contato com o administrador.';

  BEGIN
    PERFORM public.enqueue_ticket_notification_email(
      OLD.id, v_actor_id, 'ticket_deleted', v_subject, v_html, v_text,
      'deleted:' || OLD.id::text, true,
      jsonb_build_object('operation', 'delete')
    );
  EXCEPTION WHEN OTHERS THEN NULL; END;

  BEGIN
    INSERT INTO public.in_app_notifications (user_id, title, content, type_id, related_id)
    SELECT r.user_id, 'Chamado ' || v_number || ' excluído', 'O chamado "' || v_title || '" foi excluído.', 'ticket_deleted', OLD.id
    FROM public.get_ticket_notification_recipients(OLD.id, v_actor_id, true) r;
  EXCEPTION WHEN OTHERS THEN NULL; END;

  RETURN OLD;
END;
$function$;

DROP TRIGGER IF EXISTS tr_ticket_delete_notification ON public.tickets;
CREATE TRIGGER tr_ticket_delete_notification
BEFORE DELETE ON public.tickets
FOR EACH ROW EXECUTE FUNCTION public.handle_ticket_delete_notification();
