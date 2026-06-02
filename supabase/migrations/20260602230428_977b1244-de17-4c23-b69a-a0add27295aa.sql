-- Enriquecer notificações admin com número do chamado e nome do solicitante
CREATE OR REPLACE FUNCTION public.trg_notify_admin_ticket_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_opener text;
BEGIN
  v_opener := COALESCE(
    NULLIF(NEW.requester_full_name, ''),
    (SELECT NULLIF(full_name, '') FROM public.profiles WHERE id = NEW.user_id),
    (SELECT email FROM public.profiles WHERE id = NEW.user_id),
    'Usuário'
  );

  PERFORM public.create_admin_notification(
    p_type      => 'ticket_created',
    p_title     => 'Novo chamado #' || COALESCE(NEW.ticket_number, NEW.id::text),
    p_body      => 'Chamado #' || COALESCE(NEW.ticket_number, NEW.id::text)
                   || ' • Aberto por: ' || v_opener
                   || E'\nAssunto: ' || NEW.title,
    p_event_key => 'ticket_created:' || NEW.id::text,
    p_ticket_id => NEW.id,
    p_priority  => CASE WHEN NEW.priority::text IN ('alta','critica','urgente') THEN 'high' ELSE 'normal' END,
    p_link      => '/tickets/' || NEW.id::text,
    p_metadata  => jsonb_build_object(
      'ticket_number', NEW.ticket_number,
      'status', NEW.status,
      'opened_by', v_opener,
      'opened_by_user_id', NEW.user_id
    )
  );
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.repair_admin_notifications()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tickets_fixed int := 0;
  v_reports_fixed int := 0;
  t RECORD;
  r RECORD;
  v_opener text;
BEGIN
  FOR t IN
    SELECT id, ticket_number, title, priority, status, user_id, requester_full_name
    FROM public.tickets
    WHERE created_at >= now() - interval '24 hours'
      AND NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.event_key LIKE 'ticket_created:' || tickets.id::text || ':%'
      )
  LOOP
    v_opener := COALESCE(
      NULLIF(t.requester_full_name, ''),
      (SELECT NULLIF(full_name, '') FROM public.profiles WHERE id = t.user_id),
      (SELECT email FROM public.profiles WHERE id = t.user_id),
      'Usuário'
    );
    PERFORM public.create_admin_notification(
      'ticket_created',
      'Novo chamado #' || COALESCE(t.ticket_number, t.id::text),
      'Chamado #' || COALESCE(t.ticket_number, t.id::text)
        || ' • Aberto por: ' || v_opener
        || E'\nAssunto: ' || t.title,
      'ticket_created:' || t.id::text,
      t.id, NULL,
      CASE WHEN t.priority::text IN ('alta','critica','urgente') THEN 'high' ELSE 'normal' END,
      '/tickets/' || t.id::text,
      jsonb_build_object('repaired', true, 'ticket_number', t.ticket_number, 'opened_by', v_opener)
    );
    v_tickets_fixed := v_tickets_fixed + 1;
  END LOOP;

  FOR r IN
    SELECT id, title, reporter_name, priority, report_type
    FROM public.system_issue_reports
    WHERE created_at >= now() - interval '24 hours'
      AND NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.event_key LIKE 'issue_report_created:' || system_issue_reports.id::text || ':%'
      )
  LOOP
    PERFORM public.create_admin_notification(
      'system_issue_report_created',
      'Novo relato enviado por usuário',
      COALESCE(r.reporter_name, 'Usuário') || ' enviou um relato: ' || r.title,
      'issue_report_created:' || r.id::text,
      NULL, r.id,
      CASE WHEN r.priority::text IN ('alta','critica') THEN 'high' ELSE 'normal' END,
      '/admin/issue-reports?focus=' || r.id::text,
      jsonb_build_object('repaired', true, 'report_type', r.report_type)
    );
    v_reports_fixed := v_reports_fixed + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'tickets_repaired', v_tickets_fixed,
    'reports_repaired', v_reports_fixed,
    'ran_at', now()
  );
END $function$;

-- Comentários em chamados também passam a mostrar quem comentou
CREATE OR REPLACE FUNCTION public.trg_notify_admin_ticket_comment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ticket public.tickets%ROWTYPE;
  v_author text;
BEGIN
  SELECT * INTO v_ticket FROM public.tickets WHERE id = NEW.ticket_id;
  IF v_ticket.assigned_to IS NULL OR NEW.author_id = v_ticket.user_id THEN
    v_author := COALESCE(
      (SELECT NULLIF(full_name, '') FROM public.profiles WHERE id = NEW.author_id),
      (SELECT email FROM public.profiles WHERE id = NEW.author_id),
      'Usuário'
    );
    PERFORM public.create_admin_notification(
      p_type      => 'ticket_comment_added',
      p_title     => 'Nova resposta em chamado #' || COALESCE(v_ticket.ticket_number, v_ticket.id::text),
      p_body      => 'Chamado #' || COALESCE(v_ticket.ticket_number, v_ticket.id::text)
                     || ' • Resposta de: ' || v_author,
      p_event_key => 'ticket_comment:' || NEW.id::text,
      p_ticket_id => v_ticket.id,
      p_priority  => 'normal',
      p_link      => '/tickets/' || v_ticket.id::text,
      p_metadata  => jsonb_build_object('comment_id', NEW.id, 'author_id', NEW.author_id, 'author_name', v_author)
    );
  END IF;
  RETURN NEW;
END $function$;