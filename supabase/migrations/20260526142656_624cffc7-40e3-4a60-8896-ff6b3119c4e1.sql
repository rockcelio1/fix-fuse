
-- =========================================================
-- ENUMS
-- =========================================================
CREATE TYPE public.app_role AS ENUM ('solicitante','tecnico','coordenador','administrador');
CREATE TYPE public.ticket_status AS ENUM ('novo','triagem','atribuido','em_atendimento','aguardando_solicitante','aguardando_fornecedor','resolvido','fechado','cancelado');
CREATE TYPE public.ticket_priority AS ENUM ('baixa','media','alta','critica');
CREATE TYPE public.ticket_impact AS ENUM ('baixo','medio','alto');
CREATE TYPE public.ticket_urgency AS ENUM ('baixa','media','alta');
CREATE TYPE public.asset_status AS ENUM ('em_uso','em_estoque','manutencao','descartado');

-- =========================================================
-- PROFILES
-- =========================================================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  department_id UUID,
  job_title TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profiles TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- =========================================================
-- USER ROLES (separate table for security)
-- =========================================================
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, role)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.current_user_has_any_role(_roles public.app_role[])
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = ANY(_roles))
$$;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'administrador')
$$;

CREATE OR REPLACE FUNCTION public.is_staff(_user_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('tecnico','coordenador','administrador'))
$$;

-- =========================================================
-- DEPARTMENTS
-- =========================================================
CREATE TABLE public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.departments TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.departments TO authenticated;
GRANT ALL ON public.departments TO service_role;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.profiles ADD CONSTRAINT profiles_department_fk FOREIGN KEY (department_id) REFERENCES public.departments(id) ON DELETE SET NULL;

-- =========================================================
-- TECHNICAL GROUPS + MEMBERSHIP
-- =========================================================
CREATE TABLE public.technical_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  coordinator_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.technical_groups TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.technical_groups TO authenticated;
GRANT ALL ON public.technical_groups TO service_role;
ALTER TABLE public.technical_groups ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  group_id UUID NOT NULL REFERENCES public.technical_groups(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, group_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_groups TO authenticated;
GRANT ALL ON public.user_groups TO service_role;
ALTER TABLE public.user_groups ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.user_in_group(_user_id UUID, _group_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_groups WHERE user_id = _user_id AND group_id = _group_id)
$$;

CREATE OR REPLACE FUNCTION public.user_coordinates_group(_user_id UUID, _group_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.technical_groups WHERE id = _group_id AND coordinator_id = _user_id)
$$;

-- =========================================================
-- CATEGORIES / SUBCATEGORIES
-- =========================================================
CREATE TABLE public.ticket_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  icon TEXT,
  color TEXT,
  default_group_id UUID REFERENCES public.technical_groups(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_categories TO authenticated;
GRANT ALL ON public.ticket_categories TO service_role;
ALTER TABLE public.ticket_categories ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.ticket_subcategories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES public.ticket_categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(category_id, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_subcategories TO authenticated;
GRANT ALL ON public.ticket_subcategories TO service_role;
ALTER TABLE public.ticket_subcategories ENABLE ROW LEVEL SECURITY;

-- =========================================================
-- SLA CONFIG
-- =========================================================
CREATE TABLE public.ticket_sla (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  priority public.ticket_priority NOT NULL UNIQUE,
  response_minutes INT NOT NULL,
  resolution_minutes INT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_sla TO authenticated;
GRANT ALL ON public.ticket_sla TO service_role;
ALTER TABLE public.ticket_sla ENABLE ROW LEVEL SECURITY;

-- =========================================================
-- ASSETS
-- =========================================================
CREATE TABLE public.asset_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  icon TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.asset_types TO authenticated;
GRANT ALL ON public.asset_types TO service_role;
ALTER TABLE public.asset_types ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  patrimony_code TEXT UNIQUE,
  type_id UUID REFERENCES public.asset_types(id) ON DELETE SET NULL,
  manufacturer TEXT,
  model TEXT,
  serial_number TEXT,
  status public.asset_status NOT NULL DEFAULT 'em_uso',
  responsible_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  location TEXT,
  acquisition_date DATE,
  warranty_until DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assets TO authenticated;
GRANT ALL ON public.assets TO service_role;
ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;

-- =========================================================
-- TICKETS
-- =========================================================
CREATE SEQUENCE public.ticket_number_seq;

CREATE TABLE public.tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  status public.ticket_status NOT NULL DEFAULT 'novo',
  priority public.ticket_priority NOT NULL DEFAULT 'media',
  impact public.ticket_impact NOT NULL DEFAULT 'medio',
  urgency public.ticket_urgency NOT NULL DEFAULT 'media',
  category_id UUID REFERENCES public.ticket_categories(id) ON DELETE SET NULL,
  subcategory_id UUID REFERENCES public.ticket_subcategories(id) ON DELETE SET NULL,
  department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  location TEXT,
  asset_id UUID REFERENCES public.assets(id) ON DELETE SET NULL,
  group_id UUID REFERENCES public.technical_groups(id) ON DELETE SET NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  tried_solutions TEXT,
  best_contact_time TEXT,
  solution TEXT,
  response_due_at TIMESTAMPTZ,
  resolution_due_at TIMESTAMPTZ,
  first_response_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  rating INT CHECK (rating BETWEEN 1 AND 5),
  rating_comment TEXT,
  is_draft BOOLEAN NOT NULL DEFAULT false,
  time_spent_minutes INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tickets TO authenticated;
GRANT ALL ON public.tickets TO service_role;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_tickets_user ON public.tickets(user_id);
CREATE INDEX idx_tickets_assigned ON public.tickets(assigned_to);
CREATE INDEX idx_tickets_group ON public.tickets(group_id);
CREATE INDEX idx_tickets_status ON public.tickets(status);
CREATE INDEX idx_tickets_priority ON public.tickets(priority);

-- Ticket number generator: CHM-YYYY-000001 (sequential global)
CREATE OR REPLACE FUNCTION public.generate_ticket_number()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  next_n BIGINT;
BEGIN
  IF NEW.ticket_number IS NULL OR NEW.ticket_number = '' THEN
    next_n := nextval('public.ticket_number_seq');
    NEW.ticket_number := 'CHM-' || to_char(now(), 'YYYY') || '-' || lpad(next_n::text, 6, '0');
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_ticket_number BEFORE INSERT ON public.tickets
FOR EACH ROW EXECUTE FUNCTION public.generate_ticket_number();

-- Auto-compute SLA due dates on insert/priority change
CREATE OR REPLACE FUNCTION public.apply_ticket_sla()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  sla_row public.ticket_sla%ROWTYPE;
BEGIN
  SELECT * INTO sla_row FROM public.ticket_sla WHERE priority = NEW.priority;
  IF FOUND THEN
    IF TG_OP = 'INSERT' OR OLD.priority IS DISTINCT FROM NEW.priority THEN
      NEW.response_due_at := COALESCE(NEW.created_at, now()) + (sla_row.response_minutes || ' minutes')::interval;
      NEW.resolution_due_at := COALESCE(NEW.created_at, now()) + (sla_row.resolution_minutes || ' minutes')::interval;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_ticket_sla BEFORE INSERT OR UPDATE OF priority ON public.tickets
FOR EACH ROW EXECUTE FUNCTION public.apply_ticket_sla();

-- updated_at touch
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END; $$;
CREATE TRIGGER trg_tickets_updated BEFORE UPDATE ON public.tickets
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_assets_updated BEFORE UPDATE ON public.assets
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Helper: can current user view ticket
CREATE OR REPLACE FUNCTION public.can_view_ticket(_ticket_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tickets t
    WHERE t.id = _ticket_id
      AND (
        t.user_id = auth.uid()
        OR t.assigned_to = auth.uid()
        OR public.is_admin(auth.uid())
        OR (t.group_id IS NOT NULL AND public.user_in_group(auth.uid(), t.group_id))
        OR (t.group_id IS NOT NULL AND public.user_coordinates_group(auth.uid(), t.group_id))
      )
  )
$$;

-- =========================================================
-- TICKET RELATED TABLES
-- =========================================================
CREATE TABLE public.ticket_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_comments TO authenticated;
GRANT ALL ON public.ticket_comments TO service_role;
ALTER TABLE public.ticket_comments ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.ticket_internal_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_internal_notes TO authenticated;
GRANT ALL ON public.ticket_internal_notes TO service_role;
ALTER TABLE public.ticket_internal_notes ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.ticket_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  uploader_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size BIGINT,
  mime_type TEXT,
  is_internal BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_attachments TO authenticated;
GRANT ALL ON public.ticket_attachments TO service_role;
ALTER TABLE public.ticket_attachments ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.ticket_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.ticket_history TO authenticated;
GRANT ALL ON public.ticket_history TO service_role;
ALTER TABLE public.ticket_history ENABLE ROW LEVEL SECURITY;

-- =========================================================
-- KNOWLEDGE BASE
-- =========================================================
CREATE TABLE public.knowledge_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.knowledge_categories TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.knowledge_categories TO authenticated;
GRANT ALL ON public.knowledge_categories TO service_role;
ALTER TABLE public.knowledge_categories ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.knowledge_articles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID REFERENCES public.knowledge_categories(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  tags TEXT[] NOT NULL DEFAULT '{}',
  is_public BOOLEAN NOT NULL DEFAULT true,
  is_published BOOLEAN NOT NULL DEFAULT true,
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  views_count INT NOT NULL DEFAULT 0,
  helpful_count INT NOT NULL DEFAULT 0,
  not_helpful_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_articles TO authenticated;
GRANT ALL ON public.knowledge_articles TO service_role;
ALTER TABLE public.knowledge_articles ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_kb_updated BEFORE UPDATE ON public.knowledge_articles
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.article_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES public.knowledge_articles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  helpful BOOLEAN NOT NULL,
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(article_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.article_feedback TO authenticated;
GRANT ALL ON public.article_feedback TO service_role;
ALTER TABLE public.article_feedback ENABLE ROW LEVEL SECURITY;

-- =========================================================
-- NOTIFICATIONS / AUDIT / SETTINGS
-- =========================================================
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id UUID,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- =========================================================
-- RLS POLICIES
-- =========================================================
-- profiles
CREATE POLICY "profiles read all authenticated" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "profiles update own" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY "profiles admin manage" ON public.profiles FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- user_roles
CREATE POLICY "roles read own" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "roles admin manage" ON public.user_roles FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- departments
CREATE POLICY "dept read" ON public.departments FOR SELECT TO authenticated USING (true);
CREATE POLICY "dept admin manage" ON public.departments FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- technical_groups
CREATE POLICY "groups read" ON public.technical_groups FOR SELECT TO authenticated USING (true);
CREATE POLICY "groups admin manage" ON public.technical_groups FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- user_groups
CREATE POLICY "ug read" ON public.user_groups FOR SELECT TO authenticated USING (true);
CREATE POLICY "ug admin manage" ON public.user_groups FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- categories
CREATE POLICY "cat read" ON public.ticket_categories FOR SELECT TO authenticated USING (true);
CREATE POLICY "cat admin manage" ON public.ticket_categories FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "subcat read" ON public.ticket_subcategories FOR SELECT TO authenticated USING (true);
CREATE POLICY "subcat admin manage" ON public.ticket_subcategories FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- sla
CREATE POLICY "sla read" ON public.ticket_sla FOR SELECT TO authenticated USING (true);
CREATE POLICY "sla admin manage" ON public.ticket_sla FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- asset_types
CREATE POLICY "at read" ON public.asset_types FOR SELECT TO authenticated USING (true);
CREATE POLICY "at admin manage" ON public.asset_types FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- assets
CREATE POLICY "assets read staff" ON public.assets FOR SELECT TO authenticated USING (public.is_staff(auth.uid()) OR responsible_id = auth.uid());
CREATE POLICY "assets staff manage" ON public.assets FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));

-- tickets
CREATE POLICY "tickets select" ON public.tickets FOR SELECT TO authenticated USING (
  user_id = auth.uid()
  OR assigned_to = auth.uid()
  OR public.is_admin(auth.uid())
  OR (group_id IS NOT NULL AND public.user_in_group(auth.uid(), group_id))
  OR (group_id IS NOT NULL AND public.user_coordinates_group(auth.uid(), group_id))
);
CREATE POLICY "tickets insert own" ON public.tickets FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "tickets update if can view" ON public.tickets FOR UPDATE TO authenticated USING (
  user_id = auth.uid()
  OR assigned_to = auth.uid()
  OR public.is_admin(auth.uid())
  OR (group_id IS NOT NULL AND public.user_in_group(auth.uid(), group_id))
  OR (group_id IS NOT NULL AND public.user_coordinates_group(auth.uid(), group_id))
);
CREATE POLICY "tickets delete admin" ON public.tickets FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

-- comments (visible to viewers of the ticket)
CREATE POLICY "comments read" ON public.ticket_comments FOR SELECT TO authenticated USING (public.can_view_ticket(ticket_id));
CREATE POLICY "comments insert" ON public.ticket_comments FOR INSERT TO authenticated WITH CHECK (public.can_view_ticket(ticket_id) AND author_id = auth.uid());
CREATE POLICY "comments delete own or admin" ON public.ticket_comments FOR DELETE TO authenticated USING (author_id = auth.uid() OR public.is_admin(auth.uid()));

-- internal notes (staff only)
CREATE POLICY "notes read staff" ON public.ticket_internal_notes FOR SELECT TO authenticated USING (public.is_staff(auth.uid()) AND public.can_view_ticket(ticket_id));
CREATE POLICY "notes insert staff" ON public.ticket_internal_notes FOR INSERT TO authenticated WITH CHECK (public.is_staff(auth.uid()) AND author_id = auth.uid());
CREATE POLICY "notes delete own or admin" ON public.ticket_internal_notes FOR DELETE TO authenticated USING (author_id = auth.uid() OR public.is_admin(auth.uid()));

-- attachments
CREATE POLICY "att read" ON public.ticket_attachments FOR SELECT TO authenticated USING (public.can_view_ticket(ticket_id) AND (is_internal = false OR public.is_staff(auth.uid())));
CREATE POLICY "att insert" ON public.ticket_attachments FOR INSERT TO authenticated WITH CHECK (public.can_view_ticket(ticket_id) AND uploader_id = auth.uid());
CREATE POLICY "att delete own or admin" ON public.ticket_attachments FOR DELETE TO authenticated USING (uploader_id = auth.uid() OR public.is_admin(auth.uid()));

-- history
CREATE POLICY "hist read" ON public.ticket_history FOR SELECT TO authenticated USING (public.can_view_ticket(ticket_id));
CREATE POLICY "hist insert" ON public.ticket_history FOR INSERT TO authenticated WITH CHECK (public.can_view_ticket(ticket_id));

-- knowledge
CREATE POLICY "kbcat read" ON public.knowledge_categories FOR SELECT TO authenticated USING (true);
CREATE POLICY "kbcat staff manage" ON public.knowledge_categories FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));

CREATE POLICY "kb read" ON public.knowledge_articles FOR SELECT TO authenticated USING (is_published = true OR public.is_staff(auth.uid()));
CREATE POLICY "kb staff manage" ON public.knowledge_articles FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));

CREATE POLICY "fb read own or staff" ON public.article_feedback FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_staff(auth.uid()));
CREATE POLICY "fb insert own" ON public.article_feedback FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "fb update own" ON public.article_feedback FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- notifications
CREATE POLICY "notif read own" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "notif update own" ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "notif insert any auth" ON public.notifications FOR INSERT TO authenticated WITH CHECK (true);

-- audit
CREATE POLICY "audit read admin" ON public.audit_logs FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "audit insert any" ON public.audit_logs FOR INSERT TO authenticated WITH CHECK (true);

-- settings
CREATE POLICY "settings read" ON public.app_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "settings admin manage" ON public.app_settings FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- =========================================================
-- AUTO PROFILE + ROLE ON SIGNUP
-- First user becomes administrador, subsequent become solicitante.
-- =========================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  user_count INT;
  assigned_role public.app_role;
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1))
  );

  SELECT COUNT(*) INTO user_count FROM public.user_roles;
  IF user_count = 0 THEN
    assigned_role := 'administrador';
  ELSE
    assigned_role := 'solicitante';
  END IF;

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, assigned_role);
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =========================================================
-- STORAGE BUCKET (private) + POLICIES
-- =========================================================
INSERT INTO storage.buckets (id, name, public) VALUES ('ticket-attachments', 'ticket-attachments', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "att storage read" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'ticket-attachments' AND EXISTS (
  SELECT 1 FROM public.ticket_attachments a
  WHERE a.storage_path = name AND public.can_view_ticket(a.ticket_id)
));
CREATE POLICY "att storage insert" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'ticket-attachments' AND auth.uid() IS NOT NULL);
CREATE POLICY "att storage delete" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'ticket-attachments' AND public.is_staff(auth.uid()));
