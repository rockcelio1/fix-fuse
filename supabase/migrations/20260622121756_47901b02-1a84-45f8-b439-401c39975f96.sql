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
  v_full_name text := btrim(coalesce(p_full_name, ''));
  v_job_title text := nullif(btrim(coalesce(p_job_title, '')), '');
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
  v_patrimony text := nullif(regexp_replace(coalesce(p_patrimony, ''), '\D', '', 'g'), '');
  v_location_unit text := nullif(lower(btrim(coalesce(p_location_unit, ''))), '');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.' USING ERRCODE = '42501';
  END IF;

  IF v_full_name = '' THEN
    RAISE EXCEPTION 'Nome completo é obrigatório.' USING ERRCODE = '22023';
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

GRANT EXECUTE ON FUNCTION public.update_own_requester_profile(text, text, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.audit_ticket_taxonomy_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_action text;
  v_entity text := TG_TABLE_NAME;
  v_entity_id text;
  v_details jsonb;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := CASE WHEN TG_TABLE_NAME = 'ticket_categories' THEN 'categoria_criada' ELSE 'subcategoria_criada' END;
    v_entity_id := NEW.id::text;
    v_details := jsonb_build_object('name', NEW.name, 'active', COALESCE(NEW.active, true));
    IF TG_TABLE_NAME = 'ticket_subcategories' THEN
      v_details := v_details || jsonb_build_object('category_id', NEW.category_id);
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    v_entity_id := NEW.id::text;
    IF COALESCE(OLD.active, true) IS DISTINCT FROM COALESCE(NEW.active, true) THEN
      v_action := CASE
        WHEN TG_TABLE_NAME = 'ticket_categories' AND COALESCE(NEW.active, true) THEN 'categoria_ativada'
        WHEN TG_TABLE_NAME = 'ticket_categories' THEN 'categoria_desativada'
        WHEN COALESCE(NEW.active, true) THEN 'subcategoria_ativada'
        ELSE 'subcategoria_desativada'
      END;
    ELSE
      v_action := CASE WHEN TG_TABLE_NAME = 'ticket_categories' THEN 'categoria_editada' ELSE 'subcategoria_editada' END;
    END IF;
    v_details := jsonb_build_object(
      'old', to_jsonb(OLD),
      'new', to_jsonb(NEW),
      'changed_at', now()
    );
  ELSE
    RETURN COALESCE(NEW, OLD);
  END IF;

  INSERT INTO public.system_audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (v_actor, v_action, v_entity, v_entity_id, v_details);

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_ticket_categories_changes ON public.ticket_categories;
CREATE TRIGGER trg_audit_ticket_categories_changes
AFTER INSERT OR UPDATE ON public.ticket_categories
FOR EACH ROW EXECUTE FUNCTION public.audit_ticket_taxonomy_changes();

DROP TRIGGER IF EXISTS trg_audit_ticket_subcategories_changes ON public.ticket_subcategories;
CREATE TRIGGER trg_audit_ticket_subcategories_changes
AFTER INSERT OR UPDATE ON public.ticket_subcategories
FOR EACH ROW EXECUTE FUNCTION public.audit_ticket_taxonomy_changes();

CREATE INDEX IF NOT EXISTS tickets_category_subcategory_created_idx
  ON public.tickets(category_id, subcategory_id, created_at DESC);
CREATE INDEX IF NOT EXISTS tickets_user_category_subcategory_created_idx
  ON public.tickets(user_id, category_id, subcategory_id, created_at DESC);
CREATE INDEX IF NOT EXISTS tickets_status_created_idx
  ON public.tickets(status, created_at DESC);
CREATE INDEX IF NOT EXISTS ticket_subcategories_category_active_name_idx
  ON public.ticket_subcategories(category_id, active, name);
CREATE INDEX IF NOT EXISTS ticket_categories_active_name_idx
  ON public.ticket_categories(active, name);