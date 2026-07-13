
-- Allow client-side error logging (chunk-load failures) into system_logs.
-- Restricted to module='client_error' to prevent abuse.
GRANT INSERT ON public.system_logs TO authenticated, anon;

CREATE POLICY "Anyone can insert client error logs"
ON public.system_logs
FOR INSERT
TO authenticated, anon
WITH CHECK (module = 'client_error');
