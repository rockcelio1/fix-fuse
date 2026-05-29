ALTER TABLE public.dns_check_logs 
ADD COLUMN IF NOT EXISTS found_values_original TEXT[],
ADD COLUMN IF NOT EXISTS found_values_normalized TEXT[];

COMMENT ON COLUMN public.dns_check_logs.found_values_original IS 'Valores brutos retornados pelo servidor DNS';
COMMENT ON COLUMN public.dns_check_logs.found_values_normalized IS 'Valores limpos (sem ponto final, minúsculos) para comparação';
