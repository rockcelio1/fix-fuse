-- Defesa em profundidade: política RESTRICTIVE explícita de SELECT em ai_settings.
-- Garante que mesmo que uma política permissiva seja criada no futuro,
-- somente administradores poderão ler as chaves de API (openai_api_key, gemini_api_key).
DROP POLICY IF EXISTS "ai_settings select admin only (restrictive)" ON public.ai_settings;

CREATE POLICY "ai_settings select admin only (restrictive)"
ON public.ai_settings
AS RESTRICTIVE
FOR SELECT
TO authenticated
USING (public.is_admin(auth.uid()));

-- Bloqueia explicitamente o role anon de qualquer leitura, independentemente de outras políticas.
REVOKE ALL ON public.ai_settings FROM anon;