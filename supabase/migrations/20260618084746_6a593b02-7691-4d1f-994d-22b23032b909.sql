CREATE OR REPLACE FUNCTION public.validate_requester_data()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_words INTEGER;
  v_digits TEXT;
  v_ddd TEXT;
  v_valid_ddds TEXT[] := ARRAY[
    '11','12','13','14','15','16','17','18','19',
    '21','22','24','27','28',
    '31','32','33','34','35','37','38',
    '41','42','43','44','45','46','47','48','49',
    '51','53','54','55',
    '61','62','63','64','65','66','67','68','69',
    '71','73','74','75','77','79',
    '81','82','83','84','85','86','87','88','89',
    '91','92','93','94','95','96','97','98','99'
  ];
BEGIN
  IF NEW.full_name IS NOT NULL AND NEW.full_name <> '' THEN
    v_words := array_length(regexp_split_to_array(trim(NEW.full_name), '\s+'), 1);
    IF v_words IS NULL OR v_words < 2 THEN
      RAISE EXCEPTION 'Nome completo deve conter pelo menos nome e sobrenome.';
    END IF;
  END IF;

  IF NEW.phone IS NOT NULL AND NEW.phone <> '' THEN
    v_digits := regexp_replace(NEW.phone, '\D', '', 'g');
    IF length(v_digits) <> 11 THEN
      RAISE EXCEPTION 'Telefone inválido: informe DDD + 9 dígitos (11 dígitos no total).';
    END IF;
    v_ddd := substring(v_digits from 1 for 2);
    IF NOT (v_ddd = ANY(v_valid_ddds)) THEN
      RAISE EXCEPTION 'DDD inválido: % não é um DDD reconhecido no Brasil.', v_ddd;
    END IF;
  END IF;

  IF NEW.patrimony IS NOT NULL AND NEW.patrimony <> '' THEN
    IF NEW.patrimony !~ '^\d{6}$' THEN
      RAISE EXCEPTION 'Patrimônio inválido: são necessários exatamente 6 algarismos, incluindo os zeros.';
    END IF;
  END IF;

  IF NEW.location_unit IS NOT NULL AND NEW.location_unit <> '' THEN
    IF NEW.location_unit NOT IN ('vale', 'sede') THEN
      RAISE EXCEPTION 'Unidade inválida: deve ser vale ou sede.';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.validate_ticket_requester()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_digits TEXT;
  v_ddd TEXT;
  v_valid_ddds TEXT[] := ARRAY[
    '11','12','13','14','15','16','17','18','19',
    '21','22','24','27','28',
    '31','32','33','34','35','37','38',
    '41','42','43','44','45','46','47','48','49',
    '51','53','54','55',
    '61','62','63','64','65','66','67','68','69',
    '71','73','74','75','77','79',
    '81','82','83','84','85','86','87','88','89',
    '91','92','93','94','95','96','97','98','99'
  ];
BEGIN
  IF NEW.requester_phone IS NOT NULL AND NEW.requester_phone <> '' THEN
    v_digits := regexp_replace(NEW.requester_phone, '\D', '', 'g');
    IF length(v_digits) <> 11 THEN
      RAISE EXCEPTION 'Telefone do solicitante inválido: informe DDD + 9 dígitos (11 dígitos no total).';
    END IF;
    v_ddd := substring(v_digits from 1 for 2);
    IF NOT (v_ddd = ANY(v_valid_ddds)) THEN
      RAISE EXCEPTION 'DDD do solicitante inválido: % não é reconhecido no Brasil.', v_ddd;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;