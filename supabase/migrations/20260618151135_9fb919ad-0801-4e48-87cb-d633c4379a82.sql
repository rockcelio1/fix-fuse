CREATE TABLE IF NOT EXISTS public.system_notification_templates (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key   TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  channel     TEXT NOT NULL DEFAULT 'both' CHECK (channel IN ('email','in_app','both')),
  subject     TEXT NOT NULL,
  body_html   TEXT NOT NULL,
  variables   JSONB NOT NULL DEFAULT '[]'::jsonb,
  enabled     BOOLEAN NOT NULL DEFAULT true,
  default_subject   TEXT NOT NULL,
  default_body_html TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.system_notification_templates TO authenticated;
GRANT ALL    ON public.system_notification_templates TO service_role;

ALTER TABLE public.system_notification_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "auth read templates"   ON public.system_notification_templates;
DROP POLICY IF EXISTS "admin manage templates" ON public.system_notification_templates;

CREATE POLICY "auth read templates"
  ON public.system_notification_templates FOR SELECT
  TO authenticated USING (true);

CREATE POLICY "admin manage templates"
  ON public.system_notification_templates FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'))
  WITH CHECK (public.has_role(auth.uid(), 'administrador'));

CREATE OR REPLACE FUNCTION public.touch_notification_templates()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END;
$$;

DROP TRIGGER IF EXISTS trg_touch_notification_templates ON public.system_notification_templates;
CREATE TRIGGER trg_touch_notification_templates
  BEFORE UPDATE ON public.system_notification_templates
  FOR EACH ROW EXECUTE FUNCTION public.touch_notification_templates();

CREATE TABLE IF NOT EXISTS public.user_notification_sound_prefs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_key  TEXT NOT NULL,
  play_sound BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, event_key)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_notification_sound_prefs TO authenticated;
GRANT ALL ON public.user_notification_sound_prefs TO service_role;

ALTER TABLE public.user_notification_sound_prefs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user manage own sound prefs" ON public.user_notification_sound_prefs;
CREATE POLICY "user manage own sound prefs"
  ON public.user_notification_sound_prefs FOR ALL
  TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP TRIGGER IF EXISTS trg_touch_sound_prefs ON public.user_notification_sound_prefs;
CREATE TRIGGER trg_touch_sound_prefs
  BEFORE UPDATE ON public.user_notification_sound_prefs
  FOR EACH ROW EXECUTE FUNCTION public.touch_notification_templates();

CREATE OR REPLACE FUNCTION public.should_play_notification_sound(p_user_id uuid, p_event_key text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    (SELECT play_sound FROM public.user_notification_sound_prefs
      WHERE user_id = p_user_id AND event_key = p_event_key LIMIT 1),
    true
  );
$$;
GRANT EXECUTE ON FUNCTION public.should_play_notification_sound(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.render_notification_template(p_event_key text, p_vars jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_subject text; v_body text; v_key text; v_val text;
BEGIN
  SELECT subject, body_html INTO v_subject, v_body
  FROM public.system_notification_templates
  WHERE event_key = p_event_key AND enabled = true
  LIMIT 1;

  IF v_subject IS NULL THEN RETURN NULL; END IF;

  FOR v_key, v_val IN SELECT k, COALESCE(v::text,'') FROM jsonb_each_text(COALESCE(p_vars,'{}'::jsonb)) AS x(k, v)
  LOOP
    v_subject := replace(v_subject, '{{'||v_key||'}}', v_val);
    v_body    := replace(v_body,    '{{'||v_key||'}}', v_val);
  END LOOP;

  RETURN jsonb_build_object('subject', v_subject, 'body_html', v_body);
END;
$$;
GRANT EXECUTE ON FUNCTION public.render_notification_template(text, jsonb) TO authenticated, service_role;

INSERT INTO public.system_notification_templates (event_key, display_name, channel, subject, body_html, variables, default_subject, default_body_html)
VALUES
  ('ticket_created','Chamado criado','both',
   'Novo chamado #{{ticket_number}}',
   '<p>Olá {{user_name}}, seu chamado <b>#{{ticket_number}} — {{title}}</b> foi aberto com sucesso.</p>',
   '["ticket_number","title","user_name"]'::jsonb,
   'Novo chamado #{{ticket_number}}',
   '<p>Olá {{user_name}}, seu chamado <b>#{{ticket_number}} — {{title}}</b> foi aberto com sucesso.</p>'),
  ('ticket_assigned','Chamado atribuído','both',
   'Chamado #{{ticket_number}} atribuído',
   '<p>{{tech_name}}, você foi designado(a) ao chamado <b>#{{ticket_number}} — {{title}}</b>.</p>',
   '["ticket_number","title","tech_name"]'::jsonb,
   'Chamado #{{ticket_number}} atribuído',
   '<p>{{tech_name}}, você foi designado(a) ao chamado <b>#{{ticket_number}} — {{title}}</b>.</p>'),
  ('ticket_commented','Novo comentário','both',
   'Nova resposta no chamado #{{ticket_number}}',
   '<p>Há uma nova atualização no chamado <b>#{{ticket_number}} — {{title}}</b>.</p>',
   '["ticket_number","title","author"]'::jsonb,
   'Nova resposta no chamado #{{ticket_number}}',
   '<p>Há uma nova atualização no chamado <b>#{{ticket_number}} — {{title}}</b>.</p>'),
  ('ticket_resolved','Chamado resolvido','both',
   'Chamado #{{ticket_number}} resolvido',
   '<p>Seu chamado <b>#{{ticket_number}} — {{title}}</b> foi marcado como resolvido.</p>',
   '["ticket_number","title"]'::jsonb,
   'Chamado #{{ticket_number}} resolvido',
   '<p>Seu chamado <b>#{{ticket_number}} — {{title}}</b> foi marcado como resolvido.</p>'),
  ('ticket_closed','Chamado fechado','both',
   'Chamado #{{ticket_number}} fechado — avalie o atendimento',
   '<p>O chamado <b>#{{ticket_number}}</b> foi fechado. Avalie o atendimento.</p>',
   '["ticket_number","title","closure_reason","duration"]'::jsonb,
   'Chamado #{{ticket_number}} fechado — avalie o atendimento',
   '<p>O chamado <b>#{{ticket_number}}</b> foi fechado. Avalie o atendimento.</p>'),
  ('evaluation_pending','Avaliação pendente','in_app',
   'Avalie o chamado #{{ticket_number}}',
   '<p>Há uma avaliação pendente do chamado <b>#{{ticket_number}}</b>.</p>',
   '["ticket_number","title"]'::jsonb,
   'Avalie o chamado #{{ticket_number}}',
   '<p>Há uma avaliação pendente do chamado <b>#{{ticket_number}}</b>.</p>')
ON CONFLICT (event_key) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='in_app_notifications'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.in_app_notifications';
  END IF;
END $$;
