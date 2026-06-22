ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS check_phone_format;

ALTER TABLE public.profiles ADD CONSTRAINT check_phone_format
CHECK (
  phone IS NULL
  OR btrim(phone) = ''
  OR (
    length(regexp_replace(phone, '\D', '', 'g')) = 11
    AND substring(regexp_replace(phone, '\D', '', 'g') from 1 for 2) = ANY (ARRAY[
      '11','12','13','14','15','16','17','18','19',
      '21','22','24','27','28',
      '31','32','33','34','35','37','38',
      '41','42','43','44','45','46','47','48','49',
      '51','53','54','55',
      '61','62','63','64','65','66','67','68','69',
      '71','73','74','75','77','79',
      '81','82','83','84','85','86','87','88','89',
      '91','92','93','94','95','96','97','98','99'
    ])
  )
) NOT VALID;

CREATE OR REPLACE FUNCTION public.update_own_requester_profile(
  p_full_name text,
  p_job_title text,
  p_phone text,
  p_patrimony text,
  p_location_unit text
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_full_name text := nullif(btrim(coalesce(p_full_name, '')), '');
  v_job_title text := nullif(btrim(coalesce(p_job_title, '')), '');
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
  v_patrimony text := nullif(regexp_replace(coalesce(p_patrimony, ''), '\D', '', 'g'), '');
  v_location_unit text := nullif(lower(btrim(coalesce(p_location_unit, ''))), '');
  v_ddd text;
  v_valid_ddds text[] := ARRAY[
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
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.' USING ERRCODE = '42501';
  END IF;

  IF v_phone IS NOT NULL THEN
    IF length(v_phone) <> 11 THEN
      RAISE EXCEPTION 'Telefone inválido: informe DDD + 9 dígitos.' USING ERRCODE = '22023';
    END IF;
    v_ddd := substring(v_phone from 1 for 2);
    IF NOT (v_ddd = ANY(v_valid_ddds)) THEN
      RAISE EXCEPTION 'DDD inválido: % não é reconhecido no Brasil.', v_ddd USING ERRCODE = '22023';
    END IF;
  END IF;

  IF v_patrimony IS NOT NULL AND v_patrimony !~ '^\d{6}$' THEN
    RAISE EXCEPTION 'Patrimônio inválido: informe exatamente 6 algarismos.' USING ERRCODE = '22023';
  END IF;

  IF v_location_unit IS NOT NULL AND v_location_unit NOT IN ('vale', 'sede') THEN
    RAISE EXCEPTION 'Unidade inválida: deve ser vale ou sede.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.profiles
     SET full_name = v_full_name,
         job_title = v_job_title,
         phone = v_phone,
         patrimony = v_patrimony,
         location_unit = v_location_unit,
         updated_at = now()
   WHERE id = v_uid
   RETURNING * INTO v_profile;

  IF NOT FOUND THEN
    INSERT INTO public.profiles (
      id, email, full_name, job_title, phone, patrimony, location_unit,
      status, is_active, email_confirmed, updated_at
    )
    SELECT
      u.id,
      coalesce(u.email, ''),
      v_full_name,
      v_job_title,
      v_phone,
      v_patrimony,
      v_location_unit,
      'active',
      true,
      (u.email_confirmed_at IS NOT NULL),
      now()
    FROM auth.users u
    WHERE u.id = v_uid
    RETURNING * INTO v_profile;
  END IF;

  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'Perfil do usuário não encontrado.' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_profile;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.update_own_requester_profile(text, text, text, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.update_own_requester_profile(text, text, text, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.update_own_requester_profile(text, text, text, text, text) TO authenticated;