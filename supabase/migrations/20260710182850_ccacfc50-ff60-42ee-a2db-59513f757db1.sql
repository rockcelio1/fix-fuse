CREATE OR REPLACE FUNCTION public.validate_requester_data()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_digits TEXT;
  v_ddd TEXT;
  v_name TEXT;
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
  IF NEW.full_name IS NOT NULL AND btrim(NEW.full_name) <> '' THEN
    v_name := btrim(NEW.full_name);
    IF char_length(v_name) < 2 OR char_length(v_name) > 255 OR v_name ~ '[\x00-\x1F\x7F]' THEN
      RAISE EXCEPTION 'Nome inválido: informe ao menos 2 caracteres válidos.';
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