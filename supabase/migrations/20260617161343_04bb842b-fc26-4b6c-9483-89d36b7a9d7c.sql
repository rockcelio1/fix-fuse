
CREATE TABLE IF NOT EXISTS public.email_routing_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  context TEXT NOT NULL UNIQUE,
  function_name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'Geral',
  provider_configured TEXT NOT NULL DEFAULT 'system_default'
    CHECK (provider_configured IN ('system_default','resend','lovable_auth','smtp','disabled')),
  from_email TEXT,
  from_name TEXT,
  enabled BOOLEAN NOT NULL DEFAULT true,
  is_auth_related BOOLEAN NOT NULL DEFAULT false,
  requires_confirmation_for_change BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID
);

GRANT SELECT ON public.email_routing_rules TO authenticated;
GRANT ALL ON public.email_routing_rules TO service_role;

ALTER TABLE public.email_routing_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "email_routing_rules_select_auth" ON public.email_routing_rules;
CREATE POLICY "email_routing_rules_select_auth"
  ON public.email_routing_rules
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "email_routing_rules_admin_write" ON public.email_routing_rules;
CREATE POLICY "email_routing_rules_admin_write"
  ON public.email_routing_rules
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'administrador'::public.app_role));

DROP TRIGGER IF EXISTS trg_email_routing_rules_updated_at ON public.email_routing_rules;
CREATE TRIGGER trg_email_routing_rules_updated_at
  BEFORE UPDATE ON public.email_routing_rules
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.email_routing_rules (context, function_name, description, category, provider_configured, is_auth_related, requires_confirmation_for_change)
VALUES
  ('ticket_created','Novo chamado criado','Notifica quando um novo chamado é aberto.','Chamados','resend',false,false),
  ('ticket_commented','Novo comentário no chamado','Notifica novos comentários em chamados.','Chamados','resend',false,true),
  ('ticket_updated','Chamado atualizado','Notifica alterações em chamados.','Chamados','resend',false,false),
  ('ticket_closed','Chamado fechado','Notifica fechamento de chamados.','Chamados','resend',false,false),
  ('ticket_reopened','Chamado reaberto','Notifica reabertura de chamados.','Chamados','resend',false,false),
  ('ticket_assigned','Chamado atribuído','Notifica atribuição de chamados.','Chamados','resend',false,false),
  ('ticket_resolved','Chamado resolvido','Notifica resolução de chamados.','Chamados','resend',false,false),
  ('ticket_evaluated','Avaliação registrada','Notifica avaliação de chamado.','Avaliações','resend',false,false),
  ('ticket_evaluation_created','Solicitação de avaliação','Solicita avaliação ao usuário.','Avaliações','resend',false,false),
  ('issue_report_created','Relato de problema criado','Notifica novo relato de problema do sistema.','Relatos','resend',false,false),
  ('admin_notification','Notificação administrativa','Notificações para administradores.','Administração','resend',false,false),
  ('technician_notification','Notificação para técnico','Notificações operacionais para técnicos.','Administração','resend',false,false),
  ('requester_notification','Notificação para solicitante','Notificações para solicitantes.','Chamados','resend',false,false),
  ('backup_report','Relatório de backup','Relatórios de execução de backup.','Administração','resend',false,false),
  ('database_health_alert','Alerta de saúde do banco','Alertas de saúde do banco de dados.','Administração','resend',false,false),
  ('system_error_report','Relato de erro do sistema','Notifica erros do sistema.','Administração','resend',false,false),
  ('recovery','Recuperação de senha','E-mail de recuperação de senha.','Autenticação','lovable_auth',true,true),
  ('confirm_email','Confirmação de cadastro','E-mail de confirmação de cadastro.','Autenticação','lovable_auth',true,true),
  ('magic_link','Magic link','Link mágico de autenticação.','Autenticação','lovable_auth',true,true),
  ('otp','Código OTP','Código de verificação OTP.','Autenticação','lovable_auth',true,true),
  ('signup','Cadastro','E-mail de cadastro.','Autenticação','lovable_auth',true,true)
ON CONFLICT (context) DO NOTHING;

CREATE OR REPLACE FUNCTION public.resolve_email_provider(p_context text)
RETURNS text
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_ctx text := lower(coalesce(p_context, ''));
  v_rule_provider text;
  v_rule_enabled boolean;
BEGIN
  SELECT provider_configured, enabled
    INTO v_rule_provider, v_rule_enabled
    FROM public.email_routing_rules
   WHERE lower(context) = v_ctx
   LIMIT 1;

  IF FOUND THEN
    IF v_rule_enabled = false THEN
      RETURN 'disabled';
    END IF;
    IF v_rule_provider = 'system_default' THEN
      RETURN 'resend';
    END IF;
    RETURN v_rule_provider;
  END IF;

  IF v_ctx IN (
    'ticket_commented','ticket_created','ticket_updated','ticket_closed',
    'ticket_evaluated','ticket_assigned','ticket_resolved','ticket_reopened',
    'ticket_resolved_pending','ticket_evaluation_created','issue_report_created',
    'admin_notification','technician_notification','requester_notification'
  ) THEN
    RETURN 'resend';
  END IF;

  IF v_ctx IN (
    'auth','signup','recovery','magic_link','magiclink','otp','invite',
    'email_change','reauthentication','confirmacao_cadastro','recuperacao_senha',
    'codigo_confirmacao'
  ) THEN
    RETURN 'lovable_emails';
  END IF;

  RETURN 'lovable_emails';
END;
$function$;
