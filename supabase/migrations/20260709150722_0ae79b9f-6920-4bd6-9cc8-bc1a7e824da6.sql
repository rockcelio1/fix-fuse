CREATE POLICY "Anyone authenticated can read tickets_column_widths"
ON public.system_settings
FOR SELECT
TO authenticated
USING (key = 'tickets_column_widths');