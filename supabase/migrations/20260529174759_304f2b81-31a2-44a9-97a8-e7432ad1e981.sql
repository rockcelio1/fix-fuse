-- Função para listar tabelas do schema public
CREATE OR REPLACE FUNCTION public.get_public_tables()
RETURNS TABLE (tablename TEXT) AS $$
BEGIN
    RETURN QUERY 
    SELECT table_name::TEXT 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_type = 'BASE TABLE';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Função para listar colunas de uma tabela específica
CREATE OR REPLACE FUNCTION public.get_table_columns(p_table_name TEXT)
RETURNS TABLE (
    column_name TEXT, 
    data_type TEXT, 
    is_nullable TEXT, 
    column_default TEXT
) AS $$
BEGIN
    RETURN QUERY 
    SELECT 
        c.column_name::TEXT, 
        c.data_type::TEXT, 
        c.is_nullable::TEXT, 
        c.column_default::TEXT
    FROM information_schema.columns c
    WHERE c.table_name = p_table_name 
    AND c.table_schema = 'public'
    ORDER BY c.ordinal_position;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Grant permissions to service_role
GRANT EXECUTE ON FUNCTION public.get_public_tables() TO service_role;
GRANT EXECUTE ON FUNCTION public.get_table_columns(TEXT) TO service_role;
