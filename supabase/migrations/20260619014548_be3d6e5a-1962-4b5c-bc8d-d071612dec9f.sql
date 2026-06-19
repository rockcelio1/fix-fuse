
-- ============================================================
-- OneDrive: fila de retry + tabela de roteamento ampliada
-- + Badge "NOVO" (releases por feature e visualizações por usuário)
-- ============================================================

-- 1) Nova feature route para prints/screenshots de comentário
INSERT INTO public.storage_feature_routes (feature_key, feature_label, provider, folder_template, enabled)
VALUES ('ticket_screenshot', 'Print / screenshot de comentário', 'inherit',
        'Chamados/{ano}/{numero_chamado}/Prints', true)
ON CONFLICT (feature_key) DO NOTHING;

-- Atualiza templates padrão (sem sobrescrever se admin já mudou para algo diferente do default antigo)
UPDATE public.storage_feature_routes
   SET folder_template = 'Chamados/{ano}/{numero_chamado}/Comentarios/{comentario_id}'
 WHERE feature_key = 'ticket_comment_attachment'
   AND folder_template IN ('Chamados/{ano}/{numero_chamado}/Comentarios', 'Chamados/{ano}/{numero_chamado}/Comentarios/');

-- 2) Fila de retry para uploads OneDrive
CREATE TABLE IF NOT EXISTS public.onedrive_upload_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attachment_id uuid REFERENCES public.ticket_attachments(id) ON DELETE CASCADE,
  ticket_id uuid,
  comment_id uuid,
  feature_key text NOT NULL,
  folder_template text,
  target_path text,
  file_name text NOT NULL,
  file_size bigint,
  mime_type text,
  bucket_name text NOT NULL DEFAULT 'ticket-attachments',
  storage_path text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','processing','success','failed_permanent')),
  attempts int NOT NULL DEFAULT 0,
  max_attempts int NOT NULL DEFAULT 5,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  last_error_code text,
  correlation_id uuid DEFAULT gen_random_uuid(),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.onedrive_upload_queue TO authenticated;
GRANT ALL ON public.onedrive_upload_queue TO service_role;

ALTER TABLE public.onedrive_upload_queue ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins manage upload queue"
  ON public.onedrive_upload_queue
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'administrador'::public.app_role));

CREATE INDEX IF NOT EXISTS onedrive_upload_queue_status_idx
  ON public.onedrive_upload_queue (status, next_attempt_at);
CREATE INDEX IF NOT EXISTS onedrive_upload_queue_attachment_idx
  ON public.onedrive_upload_queue (attachment_id);

CREATE TRIGGER onedrive_upload_queue_touch
  BEFORE UPDATE ON public.onedrive_upload_queue
  FOR EACH ROW EXECUTE FUNCTION public.storage_touch_updated_at();

-- 3) Sistema de "feature releases" para tarja NOVO
CREATE TABLE IF NOT EXISTS public.system_feature_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  feature_key text NOT NULL UNIQUE,
  label text NOT NULL DEFAULT 'NOVO',
  description text,
  route text,
  released_at timestamptz NOT NULL DEFAULT now(),
  expires_after_days int NOT NULL DEFAULT 7,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.system_feature_releases TO authenticated;
GRANT ALL ON public.system_feature_releases TO service_role;

ALTER TABLE public.system_feature_releases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated read feature releases"
  ON public.system_feature_releases
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "admins manage feature releases"
  ON public.system_feature_releases
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'administrador'::public.app_role));

CREATE TRIGGER system_feature_releases_touch
  BEFORE UPDATE ON public.system_feature_releases
  FOR EACH ROW EXECUTE FUNCTION public.storage_touch_updated_at();

-- Visualizações por usuário (quando viu/clicou, o NOVO some)
CREATE TABLE IF NOT EXISTS public.user_feature_release_views (
  user_id uuid NOT NULL,
  feature_key text NOT NULL,
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, feature_key)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_feature_release_views TO authenticated;
GRANT ALL ON public.user_feature_release_views TO service_role;

ALTER TABLE public.user_feature_release_views ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user manages own feature views"
  ON public.user_feature_release_views
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Seed das releases desta entrega
INSERT INTO public.system_feature_releases (feature_key, label, description, route, released_at)
VALUES
  ('admin_storage_onedrive_page', 'NOVO', 'Tela de configuração do OneDrive', '/admin/storage-onedrive', now()),
  ('admin_storage_onedrive_templates', 'NOVO', 'Templates de pasta por tipo de anexo', '/admin/storage-onedrive', now()),
  ('admin_storage_onedrive_retry_queue', 'NOVO', 'Fila de retry com reenviar falhas', '/admin/storage-onedrive', now()),
  ('admin_storage_onedrive_audit_filters', 'NOVO', 'Filtros e busca nos logs de armazenamento', '/admin/storage-onedrive', now())
ON CONFLICT (feature_key) DO NOTHING;

-- 4) Função helper para enfileirar (chamada via RPC pelo edge function de upload em falha)
CREATE OR REPLACE FUNCTION public.enqueue_onedrive_retry(
  p_attachment_id uuid,
  p_ticket_id uuid,
  p_comment_id uuid,
  p_feature_key text,
  p_folder_template text,
  p_target_path text,
  p_file_name text,
  p_file_size bigint,
  p_mime_type text,
  p_bucket_name text,
  p_storage_path text,
  p_last_error text,
  p_last_error_code text,
  p_created_by uuid
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  INSERT INTO public.onedrive_upload_queue (
    attachment_id, ticket_id, comment_id, feature_key, folder_template, target_path,
    file_name, file_size, mime_type, bucket_name, storage_path,
    last_error, last_error_code, created_by, next_attempt_at
  ) VALUES (
    p_attachment_id, p_ticket_id, p_comment_id, p_feature_key, p_folder_template, p_target_path,
    p_file_name, p_file_size, p_mime_type, COALESCE(p_bucket_name,'ticket-attachments'), p_storage_path,
    p_last_error, p_last_error_code, p_created_by, now() + interval '2 minutes'
  ) RETURNING id INTO v_id;

  INSERT INTO public.storage_audit_logs (
    event_type, actor_user_id, related_entity_type, related_entity_id,
    provider, folder_path, error_code, message
  ) VALUES (
    'onedrive_queue_enqueued', p_created_by,
    CASE WHEN p_comment_id IS NOT NULL THEN 'ticket_comment' ELSE 'ticket' END,
    COALESCE(p_comment_id::text, p_ticket_id::text),
    'onedrive', p_target_path, p_last_error_code,
    'Anexo enfileirado para retry: ' || COALESCE(p_last_error, 'falha temporária')
  );

  RETURN v_id;
END $$;

GRANT EXECUTE ON FUNCTION public.enqueue_onedrive_retry(
  uuid, uuid, uuid, text, text, text, text, bigint, text, text, text, text, text, uuid
) TO service_role, authenticated;
