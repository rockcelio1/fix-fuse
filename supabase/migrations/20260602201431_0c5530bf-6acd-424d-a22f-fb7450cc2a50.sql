
-- 1. Add tech opinion + KB publish fields to tickets
ALTER TABLE public.tickets
  ADD COLUMN IF NOT EXISTS tech_opinion text,
  ADD COLUMN IF NOT EXISTS published_to_kb boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS kb_article_id uuid;

-- 2. Add ticket reference to knowledge_articles so we can index by originating ticket
ALTER TABLE public.knowledge_articles
  ADD COLUMN IF NOT EXISTS source_ticket_id uuid,
  ADD COLUMN IF NOT EXISTS source_ticket_number text;

CREATE INDEX IF NOT EXISTS idx_knowledge_articles_source_ticket
  ON public.knowledge_articles (source_ticket_id);

CREATE INDEX IF NOT EXISTS idx_knowledge_articles_tags_gin
  ON public.knowledge_articles USING GIN (tags);

-- 3. Seed default notification alert intervals (configurable)
INSERT INTO public.app_settings (key, value, updated_at)
VALUES (
  'notification_alert_intervals',
  jsonb_build_object(
    'ticket_minutes', 20,
    'issue_report_minutes', 10,
    'critical_minutes', 5,
    'default_minutes', 20,
    'enabled', true
  ),
  now()
)
ON CONFLICT (key) DO NOTHING;
