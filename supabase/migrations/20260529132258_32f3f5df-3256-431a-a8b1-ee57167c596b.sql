-- Create table for export packages
CREATE TABLE public.export_packages (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    package_type TEXT NOT NULL, -- 'database', 'installer', 'full'
    file_name TEXT NOT NULL,
    file_path TEXT,
    file_url TEXT,
    file_size BIGINT,
    status TEXT NOT NULL DEFAULT 'completed', -- 'completed', 'expired', 'deleted'
    generated_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    expires_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT
);

-- Create table for export jobs (background processing)
CREATE TABLE public.export_jobs (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    job_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'running', 'completed', 'failed'
    progress INTEGER DEFAULT 0,
    current_step TEXT,
    file_name TEXT,
    file_url TEXT,
    error_message TEXT,
    created_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    finished_at TIMESTAMP WITH TIME ZONE
);

-- Set permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON public.export_packages TO authenticated;
GRANT ALL ON public.export_packages TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.export_jobs TO authenticated;
GRANT ALL ON public.export_jobs TO service_role;

-- Enable RLS
ALTER TABLE public.export_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.export_jobs ENABLE ROW LEVEL SECURITY;

-- Policies for export_packages (Admin only for view/manage everything, users view their own)
CREATE POLICY "Admins can view all export packages" 
ON public.export_packages 
FOR SELECT 
USING (
    EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE profiles.id = auth.uid() AND profiles.role = 'administrador'
    )
);

CREATE POLICY "Users can view their own export packages" 
ON public.export_packages 
FOR SELECT 
USING (generated_by = auth.uid());

CREATE POLICY "Admins can insert/update/delete export packages" 
ON public.export_packages 
FOR ALL 
USING (
    EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE profiles.id = auth.uid() AND profiles.role = 'administrador'
    )
);

-- Policies for export_jobs
CREATE POLICY "Admins can view all export jobs" 
ON public.export_jobs 
FOR SELECT 
USING (
    EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE profiles.id = auth.uid() AND profiles.role = 'administrador'
    )
);

CREATE POLICY "Users can view their own export jobs" 
ON public.export_jobs 
FOR SELECT 
USING (created_by = auth.uid());

CREATE POLICY "Admins can manage all export jobs" 
ON public.export_jobs 
FOR ALL 
USING (
    EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE profiles.id = auth.uid() AND profiles.role = 'administrador'
    )
);