
CREATE OR REPLACE FUNCTION public.create_admin_notification(
  p_type        text,
  p_title       text,
  p_body        text,
  p_event_key   text,
  p_ticket_id   uuid DEFAULT NULL,
  p_report_id   uuid DEFAULT NULL,
  p_priority    text DEFAULT 'normal',
  p_link        text DEFAULT NULL,
  p_metadata    jsonb DEFAULT '{}'::jsonb
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  r RECORD;
  v_full_key text;
BEGIN
  FOR r IN SELECT * FROM public.get_mandatory_admin_recipients() LOOP
    v_full_key := p_event_key || ':' || r.user_id::text;

    -- Master record (idempotent)
    BEGIN
      INSERT INTO public.notifications (
        user_id, title, body, link, is_read, event_key,
        metadata, recipient_email, recipient_role, priority,
        ticket_id, report_id, type
      ) VALUES (
        r.user_id, p_title, p_body, p_link, false,
        v_full_key,
        p_metadata, r.email, 'administrador', p_priority,
        p_ticket_id, p_report_id, p_type
      )
      ON CONFLICT (event_key) DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO public.notification_delivery_queue (
        notification_type, recipient_email, ticket_id, report_id,
        event_key, payload, status, last_error
      ) VALUES (
        p_type, r.email, p_ticket_id, p_report_id, v_full_key,
        jsonb_build_object('title', p_title, 'body', p_body, 'link', p_link),
        'pending', SQLERRM
      );
    END;

    -- Mirror to bell table (consumed by NotificationBell realtime)
    BEGIN
      INSERT INTO public.in_app_notifications (
        user_id, title, content, type_id, related_id
      )
      SELECT r.user_id, p_title, p_body, p_type, COALESCE(p_ticket_id, p_report_id)
      WHERE NOT EXISTS (
        SELECT 1 FROM public.in_app_notifications
        WHERE user_id = r.user_id
          AND title = p_title
          AND content = p_body
          AND created_at >= now() - interval '1 minute'
      );
    EXCEPTION WHEN OTHERS THEN
      NULL; -- never block on bell mirror
    END;
  END LOOP;
END;
$$;
