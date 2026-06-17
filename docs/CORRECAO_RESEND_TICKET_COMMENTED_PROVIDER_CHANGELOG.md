# Changelog — Correção Resend ticket_commented

## Alterações realizadas

### Banco de dados

- Criada função `public.resolve_email_provider(context)` para separar provedores por contexto.
- Atualizada função `public.enqueue_email(jsonb, text)` para aplicar o provedor correto antes de gravar a fila/log.
- Para `ticket_commented`, o provedor agora é `resend` no momento do enfileiramento.
- Para `ticket_commented`, o remetente agora é `FACOM Service Desk <noreply@resend.chamado.facom.com.br>`.
- Restringida a execução das funções de e-mail para usuários autenticados e serviço interno.

### Dados pendentes

- Foram encontrados 12 registros pendentes corrigíveis com:
  - `context = ticket_commented`
  - `provider = lovable_emails`
  - `status IN ('Na fila', 'pending', 'queued')`
- Os 12 registros foram atualizados para:
  - `provider = resend`
  - `from_email = noreply@resend.chamado.facom.com.br`
  - `template_name = ticket_commented`
- Após o worker aceitar envios no Resend, logs administrativos correspondentes foram sincronizados para `sent` quando ainda apareciam visualmente como `queued`.

### Edge Function

- `process-email-queue` agora força Resend para contextos transacionais de aplicação.
- Falha no Resend não troca para Lovable Emails.
- Ao confirmar envio, o worker também atualiza o log administrativo principal para evitar que e-mails aceitos pelo Resend continuem aparecendo como “Na fila”.
- Logs de falha do worker passam a carregar metadata com provider, from, context e idempotency key.

### Interface administrativa

- O painel de logs de e-mail passou a mostrar alerta quando houver falhas recentes relacionadas ao Resend.

## Arquivos alterados

- `supabase/functions/process-email-queue/index.ts`
- `src/routes/admin.email-logs.tsx`
- `supabase/migrations/20260617145914_af555e9d-0341-4d98-88a4-07efac7591b0.sql`
- Migração adicional de permissão criada em seguida para restringir execução pública das funções.
- `docs/CORRECAO_RESEND_TICKET_COMMENTED_PROVIDER.md`
- `docs/CORRECAO_RESEND_TICKET_COMMENTED_PROVIDER_CHANGELOG.md`
- `docs/CORRECAO_RESEND_TICKET_COMMENTED_PROVIDER_ROLLBACK.md`
- `docs/CORRECAO_RESEND_TICKET_COMMENTED_PROVIDER_TESTES.md`

## Fora do escopo preservado

- Login.
- SSO.
- Recuperação de senha.
- E-mails de autenticação.
- DNS.
- Publicação em produção.