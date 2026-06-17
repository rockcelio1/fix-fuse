# Matriz de Roteamento de E-mail por Função + Checklist DNS Horário

## Objetivo
1. Adicionar nova aba "Roteamento por Função" no menu **E-mail**, permitindo configurar provedor (Resend / Padrão do sistema / Lovable Auth / Desativado) para cada função transacional do sistema.
2. Definir **Resend como provedor padrão global** para e-mails transacionais.
3. Centralizar a decisão de provedor em `resolve_email_provider(context)` (já existe) e estendê-la para consultar a nova tabela de regras por função.
4. Adicionar **checklist DNS automático de hora em hora** + botão de teste manual, sempre salvando o último resultado para exibição na tela.

## Escopo (cirúrgico)
- Não alterar: login, SSO, recuperação de senha, autenticação, layout fora do menu E-mail, regras de chamados.
- Sem fallback silencioso. Sem teste automático ao salvar.
- Migrations apenas aditivas e reversíveis. Nenhum DROP/TRUNCATE/DELETE sem filtro.

## Mudanças técnicas

### 1. Banco de dados (migration aditiva)
- **Nova tabela** `public.email_routing_rules`:
  - `id uuid PK`, `context text UNIQUE NOT NULL`, `function_name text`, `description text`, `category text`,
    `provider_configured text` (`system_default|resend|lovable_auth|smtp|disabled`),
    `from_email text`, `from_name text`, `enabled boolean default true`,
    `is_auth_related boolean default false`, `requires_confirmation_for_change boolean default false`,
    `created_at`, `updated_at`, `updated_by uuid`.
  - GRANTs para `authenticated` (SELECT) e `service_role` (ALL).
  - RLS: SELECT para authenticated; INSERT/UPDATE/DELETE somente `has_role(auth.uid(), 'admin')`.
  - Seed inicial com contextos detectados: `ticket_created`, `ticket_commented`, `ticket_updated`, `ticket_closed`, `ticket_reopened`, `ticket_assigned`, `ticket_status_changed`, `ticket_priority_changed`, `ticket_evaluated`, `issue_report_created`, `admin_notification`, `backup_report`, `database_health_alert`, `system_error_report`, `user_invited_by_admin` — todos `provider_configured='resend'`. Contextos de auth (`recovery`, `confirm_email`, `magic_link`, `otp`) seedados como `lovable_auth` com `is_auth_related=true` e `requires_confirmation_for_change=true`.
- **Nova tabela** `public.dns_status_snapshots`:
  - `id`, `domain text`, `checked_at timestamptz`, `overall_status text`, `details jsonb`, `triggered_by text` (`cron|manual`), `triggered_by_user uuid`.
  - GRANTs + RLS (admin-only).
- **Atualizar** `public.resolve_email_provider(context)`:
  - Primeiro consulta `email_routing_rules` (se `enabled=true`); se `provider_configured='system_default'`, cai no global (Resend); senão usa o configurado.
  - Mantém comportamento atual quando contexto não está cadastrado.
- **Cron job** (via `cron.schedule`, inserido com `supabase--insert` por conter URL/anon key): chama edge function `dns-health-check` a cada hora, grava em `dns_status_snapshots`.

### 2. Edge functions
- **Nova função** `dns-health-check`: faz lookup dos registros do domínio `resend.chamado.facom.com.br` (SPF/DKIM/MX/DMARC), grava snapshot em `dns_status_snapshots`. Aceita `triggered_by` no body.
- **Atualizar** `process-email-queue`: ler `email_routing_rules` para confirmar provedor efetivo antes de enviar; sem fallback silencioso (já implementado).

### 3. Frontend
- **Novo arquivo** `src/routes/admin.email-routing.tsx`: tabela de funções com filtros (categoria, provider, status, texto), edição inline de provider, modal de teste manual (context `email_route_manual_test`, exige confirmação, recipiente padrão `cpd@facom.com.br`), botão "Reprocessar falhas desta função".
- **Atualizar** `src/routes/admin.email-settings.tsx`: card "DNS do domínio Resend" mostrando último snapshot (status, data, origem cron/manual) + botão "Verificar agora".
- **Atualizar navegação** do menu E-mail para incluir aba "Roteamento por Função".
- Acesso restrito a admins (já há guard de rota).

### 4. Logs
- `email_send_logs` já tem `provider`. Garantir que worker grave também `provider_configured` (via metadata) para que a tela mostre "configurado vs efetivo".

## Arquivos
- **Criar**: 
  - `supabase/migrations/<ts>_email_routing_rules.sql`
  - `supabase/migrations/<ts>_dns_status_snapshots.sql`
  - `supabase/migrations/<ts>_update_resolve_email_provider.sql`
  - `supabase/functions/dns-health-check/index.ts`
  - `src/routes/admin.email-routing.tsx`
  - `docs/EMAIL_ROTEAMENTO_POR_FUNCAO.md` (+ CHANGELOG, ROLLBACK, TESTES)
- **Editar**:
  - `src/App.tsx` (rota `/admin/email-routing`)
  - `src/routes/admin.email-settings.tsx` (card DNS + último teste)
  - menu lateral de E-mail
- **Insert (não migration)**: cron `dns-health-check-hourly` via `cron.schedule`.

## Feature flags
`VITE_ENABLE_EMAIL_ROUTING_BY_FUNCTION=true`, `VITE_ENABLE_EMAIL_PROVIDER_MANUAL_TEST_ONLY=true`, `VITE_ENABLE_EMAIL_PROVIDER_AUDIT=true`.

## Rollback
- Desativar flag → UI some, roteador volta a usar apenas global.
- Migrations reversíveis: `DROP TABLE email_routing_rules`, `DROP TABLE dns_status_snapshots`, restaurar versão anterior de `resolve_email_provider` (mantida em `_ROLLBACK.md`).
- Remover cron: `cron.unschedule('dns-health-check-hourly')`.

## Testes (Preview, manuais)
1. Abrir `/admin/email-routing` → ver lista com `ticket_commented` = Resend.
2. Mudar uma função para "Padrão do sistema" → confirmar provedor efetivo = resend.
3. Modal de teste manual: cancelar não envia; confirmar envia com context `email_route_manual_test`.
4. Comentar chamado real → log mostra `provider=resend`, `context=ticket_commented`.
5. Recuperação de senha, login e SSO continuam funcionando.
6. Card DNS exibe último snapshot; botão "Verificar agora" atualiza imediatamente; cron horário grava novos snapshots.
7. Usuário comum não acessa `/admin/email-routing`.
