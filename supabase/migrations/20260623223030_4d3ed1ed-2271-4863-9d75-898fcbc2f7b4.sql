-- Estender alertas obrigatórios para incluir técnicos (não apenas administradores)
CREATE OR REPLACE FUNCTION public.get_mandatory_admin_recipients()
RETURNS TABLE(user_id uuid, email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT u.id, u.email
  FROM auth.users u
  WHERE u.email = 'cpd@facom.com.br'
  UNION
  SELECT ur.user_id, p.email
  FROM public.user_roles ur
  JOIN public.profiles p ON p.id = ur.user_id
  WHERE ur.role IN ('administrador'::app_role, 'tecnico'::app_role)
    AND p.email IS NOT NULL;
$$;