-- Update profile to set role as administrador
UPDATE public.profiles 
SET role = 'administrador' 
WHERE email = 'cpd@facom.com.br';

-- Ensure the user has the administrador role in user_roles table
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'administrador'
FROM public.profiles
WHERE email = 'cpd@facom.com.br'
ON CONFLICT (user_id, role) DO NOTHING;

-- If there's a unique constraint on user_id but not role, ensure it's set to administrador
UPDATE public.user_roles
SET role = 'administrador'
WHERE user_id IN (SELECT id FROM public.profiles WHERE email = 'cpd@facom.com.br');
