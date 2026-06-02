ALTER TABLE public.tickets
ADD COLUMN IF NOT EXISTS requester_full_name TEXT,
ADD COLUMN IF NOT EXISTS requester_job_title TEXT,
ADD COLUMN IF NOT EXISTS requester_phone TEXT;