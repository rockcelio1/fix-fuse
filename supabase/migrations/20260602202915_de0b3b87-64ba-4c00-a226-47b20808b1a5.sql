
-- 1. Tipos de notificação faltantes (FK do sino in_app_notifications)
INSERT INTO public.notification_types (id, name, description) VALUES
  ('ticket_comment_added', 'Nova Resposta em Chamado', 'Notifica quando um chamado recebe uma nova resposta.'),
  ('system_issue_report_created', 'Novo Relato Enviado', 'Notifica administradores quando um usuário envia um novo relato de problema ou melhoria.'),
  ('ticket_assigned_admin', 'Chamado sem Técnico', 'Notifica administradores sobre chamados sem técnico atribuído.')
ON CONFLICT (id) DO NOTHING;

-- 2. Deduplicar notification_delivery_queue por event_key (mantém o mais recente)
WITH ranked AS (
  SELECT id,
         row_number() OVER (PARTITION BY event_key ORDER BY created_at DESC, id DESC) AS rn
  FROM public.notification_delivery_queue
  WHERE event_key IS NOT NULL
)
DELETE FROM public.notification_delivery_queue q
USING ranked r
WHERE q.id = r.id AND r.rn > 1;

-- 3. Substituir índices parciais por índices únicos completos
DROP INDEX IF EXISTS public.notifications_event_key_uidx;
DROP INDEX IF EXISTS public.idx_notifications_event_key;

CREATE UNIQUE INDEX IF NOT EXISTS notifications_event_key_unique
  ON public.notifications (event_key);

CREATE UNIQUE INDEX IF NOT EXISTS notification_delivery_queue_event_key_unique
  ON public.notification_delivery_queue (event_key);

-- 4. Reenfileirar itens travados para reprocessamento (limite de 5 tentativas)
UPDATE public.notification_delivery_queue
SET status = 'pending',
    last_error = NULL,
    next_retry_at = now()
WHERE status IN ('retrying', 'pending')
  AND COALESCE(attempts, 0) < 5;

-- 5. Marcar como falhos os que excederam o limite (sem loop infinito)
UPDATE public.notification_delivery_queue
SET status = 'failed'
WHERE status IN ('retrying', 'pending')
  AND COALESCE(attempts, 0) >= 5;
