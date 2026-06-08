GRANT SELECT, INSERT, UPDATE, DELETE ON public.database_maintenance_runs TO authenticated;
GRANT ALL ON public.database_maintenance_runs TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.database_maintenance_backups TO authenticated;
GRANT ALL ON public.database_maintenance_backups TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.database_index_recommendations TO authenticated;
GRANT ALL ON public.database_index_recommendations TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.export_jobs TO authenticated;
GRANT ALL ON public.export_jobs TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.export_packages TO authenticated;
GRANT ALL ON public.export_packages TO service_role;