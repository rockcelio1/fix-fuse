CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
DECLARE
  user_count INT;
  assigned_role public.app_role;
  existing_profile_id uuid;
BEGIN
  -- Verificar se já existe um perfil com este e-mail (importado do M365)
  SELECT id INTO existing_profile_id FROM public.profiles WHERE email = NEW.email;

  IF existing_profile_id IS NOT NULL THEN
    -- Se o ID já for o mesmo, não faz nada (evita erro de recursão ou duplicata se o trigger disparar novamente)
    IF existing_profile_id != NEW.id THEN
      -- Atualiza o perfil existente para usar o novo ID do Auth
      UPDATE public.profiles
      SET id = NEW.id,
          full_name = COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', full_name),
          updated_at = now()
      WHERE id = existing_profile_id;
    END IF;
  ELSE
    -- Criar novo perfil
    INSERT INTO public.profiles (id, email, full_name)
    VALUES (
      NEW.id,
      NEW.email,
      COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1))
    );
  END IF;

  -- Atribuição de Papel (RBAC)
  -- Se o usuário já tiver papel, não faz nada
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = NEW.id) THEN
    SELECT COUNT(*) INTO user_count FROM public.user_roles;
    IF user_count = 0 THEN
      assigned_role := 'administrador';
    ELSE
      assigned_role := 'solicitante';
    END IF;
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, assigned_role);
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
