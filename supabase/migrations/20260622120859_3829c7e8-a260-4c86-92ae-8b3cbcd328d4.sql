
-- 1) Função de normalização
CREATE OR REPLACE FUNCTION public.normalize_category_name(p_name text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v text := coalesce(p_name, '');
  v_words text[];
  v_word text;
  v_lower text;
  v_out text[] := ARRAY[]::text[];
  -- dicionário simples de correções (lowercase sem acento -> forma canônica)
  v_dict jsonb := jsonb_build_object(
    'trinemsanto', 'Treinamento',
    'trinemsamto', 'Treinamento',
    'treinemento', 'Treinamento',
    'treinameto',  'Treinamento',
    'treinamento', 'Treinamento',
    'usuario',     'Usuário',
    'usuarios',    'Usuários',
    'informatica', 'Informática',
    'inicial',     'Inicial',
    'de',          'de',
    'da',          'da',
    'do',          'do',
    'das',         'das',
    'dos',         'dos',
    'e',           'e'
  );
BEGIN
  -- trim e colapsa espaços
  v := btrim(regexp_replace(v, '\s+', ' ', 'g'));
  IF v = '' THEN
    RETURN v;
  END IF;

  v_words := regexp_split_to_array(v, '\s+');

  FOREACH v_word IN ARRAY v_words LOOP
    -- chave de busca: lower + remoção básica de acentos comuns
    v_lower := lower(v_word);
    v_lower := translate(v_lower,
                         'áàâãäéèêëíìîïóòôõöúùûüç',
                         'aaaaaeeeeiiiiooooouuuuc');

    IF v_dict ? v_lower THEN
      v_out := v_out || (v_dict ->> v_lower);
    ELSE
      -- title case por padrão (primeira letra maiúscula, resto minúsculo)
      v_out := v_out || (upper(substring(v_word from 1 for 1)) || lower(substring(v_word from 2)));
    END IF;
  END LOOP;

  RETURN array_to_string(v_out, ' ');
END;
$$;

-- 2) Triggers de normalização
CREATE OR REPLACE FUNCTION public.trg_normalize_category_name()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.name IS NOT NULL THEN
    NEW.name := public.normalize_category_name(NEW.name);
    IF NEW.name = '' THEN
      RAISE EXCEPTION 'Nome inválido: informe um nome com pelo menos 1 caractere.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS ticket_categories_normalize_name ON public.ticket_categories;
CREATE TRIGGER ticket_categories_normalize_name
  BEFORE INSERT OR UPDATE OF name ON public.ticket_categories
  FOR EACH ROW EXECUTE FUNCTION public.trg_normalize_category_name();

DROP TRIGGER IF EXISTS ticket_subcategories_normalize_name ON public.ticket_subcategories;
CREATE TRIGGER ticket_subcategories_normalize_name
  BEFORE INSERT OR UPDATE OF name ON public.ticket_subcategories
  FOR EACH ROW EXECUTE FUNCTION public.trg_normalize_category_name();

-- 3) Normaliza dados existentes
UPDATE public.ticket_categories SET name = public.normalize_category_name(name)
  WHERE name IS DISTINCT FROM public.normalize_category_name(name);
UPDATE public.ticket_subcategories SET name = public.normalize_category_name(name)
  WHERE name IS DISTINCT FROM public.normalize_category_name(name);

-- 4) Consolida duplicidades de CATEGORIAS (case-insensitive)
DO $dedupe_cat$
DECLARE
  r record;
  v_canonical uuid;
  v_dup uuid;
BEGIN
  FOR r IN
    SELECT lower(name) AS key, array_agg(id ORDER BY created_at) AS ids
    FROM public.ticket_categories
    GROUP BY lower(name)
    HAVING count(*) > 1
  LOOP
    v_canonical := r.ids[1];
    FOREACH v_dup IN ARRAY r.ids[2:array_length(r.ids,1)] LOOP
      -- migra subcategorias do duplicado para o canônico (resolvendo conflito de nome)
      UPDATE public.ticket_subcategories sub_d
         SET category_id = v_canonical
       WHERE sub_d.category_id = v_dup
         AND NOT EXISTS (
           SELECT 1 FROM public.ticket_subcategories sub_c
            WHERE sub_c.category_id = v_canonical
              AND lower(sub_c.name) = lower(sub_d.name)
         );
      -- subcategorias duplicadas dentro do canônico: remove a do duplicado (após mover tickets)
      UPDATE public.tickets t
         SET subcategory_id = (
           SELECT sub_c.id FROM public.ticket_subcategories sub_c
            WHERE sub_c.category_id = v_canonical
              AND lower(sub_c.name) = (SELECT lower(sub_d.name) FROM public.ticket_subcategories sub_d WHERE sub_d.id = t.subcategory_id)
            LIMIT 1
         )
       WHERE t.subcategory_id IN (SELECT id FROM public.ticket_subcategories WHERE category_id = v_dup);

      DELETE FROM public.ticket_subcategories WHERE category_id = v_dup;

      -- migra tickets do duplicado para o canônico
      UPDATE public.tickets SET category_id = v_canonical WHERE category_id = v_dup;

      DELETE FROM public.ticket_categories WHERE id = v_dup;
    END LOOP;
  END LOOP;
END;
$dedupe_cat$;

-- 5) Consolida duplicidades de SUBCATEGORIAS dentro da mesma categoria
DO $dedupe_sub$
DECLARE
  r record;
  v_canonical uuid;
  v_dup uuid;
BEGIN
  FOR r IN
    SELECT category_id, lower(name) AS key, array_agg(id ORDER BY created_at) AS ids
    FROM public.ticket_subcategories
    GROUP BY category_id, lower(name)
    HAVING count(*) > 1
  LOOP
    v_canonical := r.ids[1];
    FOREACH v_dup IN ARRAY r.ids[2:array_length(r.ids,1)] LOOP
      UPDATE public.tickets SET subcategory_id = v_canonical WHERE subcategory_id = v_dup;
      DELETE FROM public.ticket_subcategories WHERE id = v_dup;
    END LOOP;
  END LOOP;
END;
$dedupe_sub$;

-- 6) Índices únicos case-insensitive
DROP INDEX IF EXISTS public.ticket_categories_name_ci_uidx;
CREATE UNIQUE INDEX ticket_categories_name_ci_uidx
  ON public.ticket_categories (lower(name));

DROP INDEX IF EXISTS public.ticket_subcategories_cat_name_ci_uidx;
CREATE UNIQUE INDEX ticket_subcategories_cat_name_ci_uidx
  ON public.ticket_subcategories (category_id, lower(name));

-- 7) Índices de performance para os filtros da lista de chamados
CREATE INDEX IF NOT EXISTS tickets_category_id_idx     ON public.tickets(category_id);
CREATE INDEX IF NOT EXISTS tickets_subcategory_id_idx  ON public.tickets(subcategory_id);
