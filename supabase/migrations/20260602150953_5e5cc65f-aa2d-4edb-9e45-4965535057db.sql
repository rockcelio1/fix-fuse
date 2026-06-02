ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS patrimony text,
  ADD COLUMN IF NOT EXISTS location_unit text,
  ADD COLUMN IF NOT EXISTS last_ticket_titles text[] NOT NULL DEFAULT '{}'::text[];