
-- =========================================================================
-- Phase 1: Admin mandatory notifications + delivery queue + repair monitor
-- Surgical, additive only. Does not alter existing data or columns.
-- =========================================================================

-- 1. Extend notifications table (additive)
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS recipient_email text,
  ADD COLUMN IF NOT EXISTS recipient_role  text,
  ADD COLUMN IF NOT EXISTS priority        text DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS report_id       uuid,
  ADD COLUMN IF NOT EXISTS ticket_id       uuid,
  ADD COLUMN IF NOT EXISTS type            text;

CREATE UNIQUE INDEX IF NOT EXISTS notifications_event_key_uidx
  ON public.notifications (event_key) WHERE event_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS notifications_user_unread_idx
  ON public.notifications (user_id, is_read, created_at DESC);

CREATE INDEX IF NOT EXISTS notifications_recipient_email_idx
  ON public.notifications (recipient_email, created_at DESC);

-- 2. Delivery queue
CREATE TABLE IF NOT EXISTS public.notification_delivery_queue (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_type text NOT NULL,
  recipient_email   text NOT NULL,
  ticket_id         uuid,
  report_id         uuid,
  event_key         text,
  payload           jsonb NOT NULL DEFAULT '{}'::jsonb,
  status            text NOT NULL DEFAULT 'pending',
  attempts          int  NOT NULL DEFAULT 0,
  max_attempts      int  NOT NULL DEFAULT 5,
  next_retry_at     timestamptz,
  last_error        text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, UPDATE ON public.notification_delivery_queue TO authenticated;
GRANT ALL ON public.notification_delivery_queue TO service_role;

ALTER TABLE public.notification_delivery_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read delivery queue" ON public.notification_delivery_queue;
CREATE POLICY "Admins read delivery queue"
  ON public.notification_delivery_queue FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Admins update delivery queue" ON public.notification_delivery_queue;
CREATE POLICY "Admins update delivery queue"
  ON public.notification_delivery_queue FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE INDEX IF NOT EXISTS ndq_pending_idx
  ON public.notification_delivery_queue (status, next_retry_at);

-- 3. Helper: returns user_id(s) of mandatory admin recipients
CREATE OR REPLACE FUNCTION public.get_mandatory_admin_recipients()
RETURNS TABLE(user_id uuid, email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT u.id, u.email
  FROM auth.users u
  WHERE u.email = 'cpd@facom.com.br'
  UNION
  SELECT ur.user_id, p.email
  FROM public.user_roles ur
  JOIN public.profiles p ON p.id = ur.user_id
  WHERE ur.role = 'administrador'::app_role
    AND p.email IS NOT NULL;
$$;

-- 4. Core inserter (idempotent via event_key)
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
BEGIN
  FOR r IN SELECT * FROM public.get_mandatory_admin_recipients() LOOP
    BEGIN
      INSERT INTO public.notifications (
        user_id, title, body, link, is_read, event_key,
        metadata, recipient_email, recipient_role, priority,
        ticket_id, report_id, type
      ) VALUES (
        r.user_id, p_title, p_body, p_link, false,
        p_event_key || ':' || r.user_id::text,
        p_metadata, r.email, 'administrador', p_priority,
        p_ticket_id, p_report_id, p_type
      )
      ON CONFLICT (event_key) DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO public.notification_delivery_queue (
        notification_type, recipient_email, ticket_id, report_id,
        event_key, payload, status, last_error
      ) VALUES (
        p_type, r.email, p_ticket_id, p_report_id,
        p_event_key || ':' || r.user_id::text,
        jsonb_build_object('title', p_title, 'body', p_body, 'link', p_link, 'priority', p_priority, 'metadata', p_metadata),
        'pending', SQLERRM
      );
    END;
  END LOOP;
END;
$$;

-- 5. Triggers
CREATE OR REPLACE FUNCTION public.trg_notify_admin_ticket_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.create_admin_notification(
    p_type      => 'ticket_created',
    p_title     => 'Novo chamado recebido',
    p_body      => 'Chamado #' || COALESCE(NEW.ticket_number, NEW.id::text) || ': ' || NEW.title,
    p_event_key => 'ticket_created:' || NEW.id::text,
    p_ticket_id => NEW.id,
    p_priority  => CASE WHEN NEW.priority::text IN ('alta','critica','urgente') THEN 'high' ELSE 'normal' END,
    p_link      => '/tickets/' || NEW.id::text,
    p_metadata  => jsonb_build_object('ticket_number', NEW.ticket_number, 'status', NEW.status)
  );
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_admin_notify_ticket_insert ON public.tickets;
CREATE TRIGGER trg_admin_notify_ticket_insert
AFTER INSERT ON public.tickets
FOR EACH ROW EXECUTE FUNCTION public.trg_notify_admin_ticket_insert();

CREATE OR REPLACE FUNCTION public.trg_notify_admin_ticket_comment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ticket public.tickets%ROWTYPE;
BEGIN
  SELECT * INTO v_ticket FROM public.tickets WHERE id = NEW.ticket_id;
  -- Notify admin when ticket has no technician assigned, or comment is by the requester
  IF v_ticket.assigned_to IS NULL OR NEW.author_id = v_ticket.user_id THEN
    PERFORM public.create_admin_notification(
      p_type      => 'ticket_comment_added',
      p_title     => 'Nova resposta em chamado',
      p_body      => 'Chamado #' || COALESCE(v_ticket.ticket_number, v_ticket.id::text) || ' recebeu uma nova resposta',
      p_event_key => 'ticket_comment:' || NEW.id::text,
      p_ticket_id => v_ticket.id,
      p_priority  => 'normal',
      p_link      => '/tickets/' || v_ticket.id::text,
      p_metadata  => jsonb_build_object('comment_id', NEW.id, 'author_id', NEW.author_id)
    );
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_admin_notify_ticket_comment ON public.ticket_comments;
CREATE TRIGGER trg_admin_notify_ticket_comment
AFTER INSERT ON public.ticket_comments
FOR EACH ROW EXECUTE FUNCTION public.trg_notify_admin_ticket_comment();

CREATE OR REPLACE FUNCTION public.trg_notify_admin_issue_report()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.create_admin_notification(
    p_type      => 'system_issue_report_created',
    p_title     => 'Novo relato enviado por usuário',
    p_body      => COALESCE(NEW.reporter_name, 'Usuário') || ' enviou um relato: ' || NEW.title,
    p_event_key => 'issue_report_created:' || NEW.id::text,
    p_report_id => NEW.id,
    p_priority  => CASE WHEN NEW.priority::text IN ('alta','critica') THEN 'high' ELSE 'normal' END,
    p_link      => '/admin/issue-reports?focus=' || NEW.id::text,
    p_metadata  => jsonb_build_object('report_type', NEW.report_type, 'reporter_email', NEW.reporter_email)
  );
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_admin_notify_issue_report ON public.system_issue_reports;
CREATE TRIGGER trg_admin_notify_issue_report
AFTER INSERT ON public.system_issue_reports
FOR EACH ROW EXECUTE FUNCTION public.trg_notify_admin_issue_report();

-- 6. Repair monitor (creates missing admin notifications from last 24h)
CREATE OR REPLACE FUNCTION public.repair_admin_notifications()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tickets_fixed int := 0;
  v_reports_fixed int := 0;
  t RECORD;
  r RECORD;
BEGIN
  FOR t IN
    SELECT id, ticket_number, title, priority, status
    FROM public.tickets
    WHERE created_at >= now() - interval '24 hours'
      AND NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.event_key LIKE 'ticket_created:' || tickets.id::text || ':%'
      )
  LOOP
    PERFORM public.create_admin_notification(
      'ticket_created',
      'Novo chamado recebido',
      'Chamado #' || COALESCE(t.ticket_number, t.id::text) || ': ' || t.title,
      'ticket_created:' || t.id::text,
      t.id, NULL,
      CASE WHEN t.priority::text IN ('alta','critica','urgente') THEN 'high' ELSE 'normal' END,
      '/tickets/' || t.id::text,
      jsonb_build_object('repaired', true, 'ticket_number', t.ticket_number)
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
END $$;

GRANT EXECUTE ON FUNCTION public.repair_admin_notifications() TO authenticated, service_role;

-- 7. Schedule (every minute) — drop existing schedule if present, then create
DO $$
DECLARE
  v_jobid bigint;
BEGIN
  SELECT jobid INTO v_jobid FROM cron.job WHERE jobname = 'repair_admin_notifications_every_minute';
  IF v_jobid IS NOT NULL THEN
    PERFORM cron.unschedule(v_jobid);
  END IF;
  PERFORM cron.schedule(
    'repair_admin_notifications_every_minute',
    '* * * * *',
    $cron$ SELECT public.repair_admin_notifications(); $cron$
  );
END $$;

-- 8. Realtime: ensure delivery queue is published
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='notification_delivery_queue'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.notification_delivery_queue';
  END IF;
END $$;
