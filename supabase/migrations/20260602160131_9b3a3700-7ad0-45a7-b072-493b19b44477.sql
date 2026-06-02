-- Atualiza trigger de validação do perfil (profiles)
CREATE OR REPLACE FUNCTION validate_requester_data()
RETURNS TRIGGER AS $$
DECLARE
  v_words INTEGER;
  v_digits TEXT;
BEGIN
  -- Nome completo: pelo menos 2 palavras com 2+ letras
  IF NEW.full_name IS NOT NULL AND NEW.full_name <> '' THEN
    v_words := array_length(
      regexp_split_to_array(trim(NEW.full_name), '\s+'),
      1
    );
    IF v_words IS NULL OR v_words < 2 THEN
      RAISE EXCEPTION 'Nome completo deve conter pelo menos nome e sobrenome.';
    END IF;
  END IF;

  -- Telefone: aceita formatos com DDD 27 (apenas dígitos: começa com 27 e tem 11 dígitos)
  IF NEW.phone IS NOT NULL AND NEW.phone <> '' THEN
    v_digits := regexp_replace(NEW.phone, '\D', '', 'g');
    IF v_digits !~ '^27\d{9}$' THEN
      RAISE EXCEPTION 'Telefone inválido: utilize o DDD 27 seguido de 9 dígitos no padrão (27) xxxxx-xxxx.';
    END IF;
  END IF;

  -- Patrimônio: exatamente 6 dígitos
  IF NEW.patrimony IS NOT NULL AND NEW.patrimony <> '' THEN
    IF NEW.patrimony !~ '^\d{6}$' THEN
      RAISE EXCEPTION 'Patrimônio inválido: são necessários exatamente 6 algarismos, incluindo os zeros.';
    END IF;
  END IF;

  -- Unidade: vale ou sede
  IF NEW.location_unit IS NOT NULL AND NEW.location_unit <> '' THEN
    IF NEW.location_unit NOT IN ('vale', 'sede') THEN
      RAISE EXCEPTION 'Unidade inválida: deve ser vale ou sede.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Atualiza trigger de validação do chamado (tickets)
CREATE OR REPLACE FUNCTION validate_ticket_requester()
RETURNS TRIGGER AS $$
DECLARE
  v_digits TEXT;
BEGIN
  IF NEW.requester_phone IS NOT NULL AND NEW.requester_phone <> '' THEN
    v_digits := regexp_replace(NEW.requester_phone, '\D', '', 'g');
    IF v_digits !~ '^27\d{9}$' THEN
      RAISE EXCEPTION 'Telefone do solicitante inválido: utilize o DDD 27 seguido de 9 dígitos.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;