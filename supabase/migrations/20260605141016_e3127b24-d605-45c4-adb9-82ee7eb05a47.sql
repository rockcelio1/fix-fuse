-- 1. Credential Entries: Standardize to is_admin() and restrict roles
DROP POLICY IF EXISTS "Admins can delete cofre entries" ON credential_entries;
DROP POLICY IF EXISTS "Admins can insert cofre entries" ON credential_entries;
DROP POLICY IF EXISTS "Authorized users can update cofre entries" ON credential_entries;
DROP POLICY IF EXISTS "Authorized users can view cofre entries" ON credential_entries;

CREATE POLICY "Admins can delete cofre entries" ON credential_entries
FOR DELETE TO authenticated USING (is_admin(auth.uid()));

CREATE POLICY "Admins can insert cofre entries" ON credential_entries
FOR INSERT TO authenticated WITH CHECK (is_admin(auth.uid()));

CREATE POLICY "Authorized users can update cofre entries" ON credential_entries
FOR UPDATE TO authenticated USING (is_admin(auth.uid()) OR (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND can_edit_credentials = true AND is_active = true)));

CREATE POLICY "Authorized users can view cofre entries" ON credential_entries
FOR SELECT TO authenticated USING (is_admin(auth.uid()) OR (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_active = true AND can_edit_credentials = true)));

-- 2. AI Prompt History: Restrict to authenticated only
DROP POLICY IF EXISTS "Admins can manage AI prompt history" ON ai_prompt_history;
CREATE POLICY "Admins can manage AI prompt history" ON ai_prompt_history
FOR ALL TO authenticated USING (is_admin(auth.uid()));

-- 3. Email Send Logs: Ensure recipient check
DROP POLICY IF EXISTS "Users can view their own email logs" ON email_send_logs;
CREATE POLICY "Users can view their own email logs" ON email_send_logs
FOR SELECT TO authenticated 
USING (
  related_user_id = auth.uid() 
  AND recipient_email = (SELECT email FROM auth.users WHERE id = auth.uid())
);

-- 4. Notification Delivery Queue: Ensure only service_role and admins (implicit via table permissions and existing admin policies)
-- The audit noted no explicit INSERT policy for non-admins. We leave it restricted.
-- Just ensuring the SELECT/UPDATE are tight.
DROP POLICY IF EXISTS "Admins read delivery queue" ON notification_delivery_queue;
DROP POLICY IF EXISTS "Admins update delivery queue" ON notification_delivery_queue;
CREATE POLICY "Admins read delivery queue" ON notification_delivery_queue FOR SELECT TO authenticated USING (is_admin(auth.uid()));
CREATE POLICY "Admins update delivery queue" ON notification_delivery_queue FOR UPDATE TO authenticated USING (is_admin(auth.uid()));

-- 5. System Settings: Restrict sensitive keys
DROP POLICY IF EXISTS "Allow authenticated read-only access" ON system_settings;
CREATE POLICY "Allow non-admins read branding settings" ON system_settings
FOR SELECT TO authenticated 
USING (key = 'branding' OR is_admin(auth.uid()));

-- 6. Profiles: Column-level protection is handled by trigger, but we ensure the trigger exists and covers all columns
-- Re-applying the trigger function to be sure it's the latest version mentioned in findings
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- If the requester is an admin, allow all changes
  IF public.is_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  -- Prevent non-admins from changing privileged fields
  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.is_technical IS DISTINCT FROM OLD.is_technical
     OR NEW.status IS DISTINCT FROM OLD.status
     OR NEW.can_edit_credentials IS DISTINCT FROM OLD.can_edit_credentials
     OR NEW.force_password_change IS DISTINCT FROM OLD.force_password_change
     OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'Não autorizado: alteração de campos privilegiados é restrita a administradores.';
  END IF;

  RETURN NEW;
END;
$function$;

-- Ensure the trigger is attached correctly (BEFORE UPDATE)
DROP TRIGGER IF EXISTS trg_prevent_profile_privilege_escalation ON profiles;
CREATE TRIGGER trg_prevent_profile_privilege_escalation
BEFORE UPDATE ON profiles
FOR EACH ROW EXECUTE FUNCTION prevent_profile_privilege_escalation();
