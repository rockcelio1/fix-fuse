
-- 1) Função de validação dos dados do solicitante
CREATE OR REPLACE FUNCTION public.validate_requester_data()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_words int;
  v_digits text;
BEGIN
  -- Patrimônio: deve ter exatamente 6 algarismos (quando informado)
  IF NEW.patrimony IS NOT NULL AND NEW.patrimony <> '' THEN
    IF NEW.patrimony !~ '^\d{6}$' THEN
      RAISE EXCEPTION 'Patrimônio inválido: são necessários exatamente 6 algarismos do número, incluindo os zeros.';
    END IF;
  END IF;

  -- Telefone: aceita formatos com DDD 27 (apenas dígitos: começa com 27 e tem 10 dígitos)
  IF NEW.phone IS NOT NULL AND NEW.phone <> '' THEN
    v_digits := regexp_replace(NEW.phone, '\D', '', 'g');
    IF v_digits !~ '^27\d{8}$' THEN
      RAISE EXCEPTION 'Telefone inválido: utilize o DDD 27 seguido de 8 dígitos no padrão (27) xxxx-xxxx.';
    END IF;
  END IF;

  -- Nome completo: pelo menos 2 palavras com 2+ letras (quando informado)
  IF NEW.full_name IS NOT NULL AND btrim(NEW.full_name) <> '' THEN
    SELECT count(*) INTO v_words
    FROM regexp_split_to_table(btrim(NEW.full_name), '\s+') AS w
    WHERE length(w) >= 2;
    IF v_words < 2 THEN
      RAISE EXCEPTION 'Nome completo inválido: informe pelo menos nome e sobrenome.';
    END IF;
  END IF;

  -- Unidade de alocação: somente vale ou sede (quando informado)
  IF NEW.location_unit IS NOT NULL AND NEW.location_unit <> '' THEN
    IF lower(NEW.location_unit) NOT IN ('vale','sede') THEN
      RAISE EXCEPTION 'Unidade inválida: selecione Vale ou Sede.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_profile_requester ON public.profiles;
CREATE TRIGGER trg_validate_profile_requester
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.validate_requester_data();

-- 2) Validação equivalente em tickets (campos do solicitante)
CREATE OR REPLACE FUNCTION public.validate_ticket_requester()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_words int;
  v_digits text;
BEGIN
  IF NEW.requester_full_name IS NOT NULL AND btrim(NEW.requester_full_name) <> '' THEN
    SELECT count(*) INTO v_words
    FROM regexp_split_to_table(btrim(NEW.requester_full_name), '\s+') AS w
    WHERE length(w) >= 2;
    IF v_words < 2 THEN
      RAISE EXCEPTION 'Nome do solicitante inválido: informe pelo menos nome e sobrenome.';
    END IF;
  END IF;

  IF NEW.requester_phone IS NOT NULL AND NEW.requester_phone <> '' THEN
    v_digits := regexp_replace(NEW.requester_phone, '\D', '', 'g');
    IF v_digits !~ '^27\d{8}$' THEN
      RAISE EXCEPTION 'Telefone do solicitante inválido: utilize o DDD 27 seguido de 8 dígitos.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_ticket_requester ON public.tickets;
CREATE TRIGGER trg_validate_ticket_requester
BEFORE INSERT OR UPDATE ON public.tickets
FOR EACH ROW EXECUTE FUNCTION public.validate_ticket_requester();

-- 3) Policies de Storage para o bucket ticket-attachments (privado)
DROP POLICY IF EXISTS "ticket_attachments_read_authenticated" ON storage.objects;
CREATE POLICY "ticket_attachments_read_authenticated"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'ticket-attachments');

DROP POLICY IF EXISTS "ticket_attachments_insert_authenticated" ON storage.objects;
CREATE POLICY "ticket_attachments_insert_authenticated"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'ticket-attachments');

DROP POLICY IF EXISTS "ticket_attachments_delete_own_or_admin" ON storage.objects;
CREATE POLICY "ticket_attachments_delete_own_or_admin"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'ticket-attachments'
  AND (owner = auth.uid() OR public.is_admin(auth.uid()))
);
