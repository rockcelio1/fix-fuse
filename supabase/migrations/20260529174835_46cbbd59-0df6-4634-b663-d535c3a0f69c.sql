-- Grants para export_jobs
GRANT ALL ON public.export_jobs TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.export_jobs TO authenticated;

-- Grants para export_packages
GRANT ALL ON public.export_packages TO service_role;
GRANT SELECT ON public.export_packages TO authenticated;
GRANT SELECT ON public.export_packages TO anon;
