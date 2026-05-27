-- Add columns to tickets table
ALTER TABLE public.tickets 
ADD COLUMN IF NOT EXISTS on_behalf_of_id UUID REFERENCES public.profiles(id),
ADD COLUMN IF NOT EXISTS opened_by_id UUID REFERENCES public.profiles(id);

-- Update RLS policy to allow users to see tickets they opened OR are responsible for
DROP POLICY IF EXISTS "tickets select" ON public.tickets;
CREATE POLICY "tickets select" ON public.tickets
FOR SELECT 
TO authenticated
USING (
  (user_id = auth.uid()) OR 
  (opened_by_id = auth.uid()) OR
  (on_behalf_of_id = auth.uid()) OR
  (assigned_to = auth.uid()) OR 
  is_admin(auth.uid()) OR 
  ((group_id IS NOT NULL) AND user_in_group(auth.uid(), group_id)) OR 
  ((group_id IS NOT NULL) AND user_coordinates_group(auth.uid(), group_id))
);

-- Grant permissions (if needed, though standard ones usually apply to existing tables)
GRANT SELECT, INSERT, UPDATE ON public.tickets TO authenticated;
