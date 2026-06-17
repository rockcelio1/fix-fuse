# Correção Resend — ticket_commented

## Problema original

E-mails de comentário de chamado estavam entrando na fila auditável com:

- `context = ticket_commented`
- `template_name = ticket_commented`
- `provider = lovable_emails`
- `from_email = noreply@notify.chamado.facom.com.br`

Isso acontecia antes do envio, no momento de enfileirar/logar o e-mail.

## Causa raiz

A função central de enfileiramento `public.enqueue_email(jsonb, text)` ainda definia o provedor padrão como `lovable_emails` e o remetente como `noreply@notify.chamado.facom.com.br` para registros transacionais, inclusive quando o contexto era `ticket_commented`.

O fluxo real auditado foi:

1. O comentário é salvo em `public.ticket_comments`.
2. O gatilho `tr_comment_notification` executa `public.handle_comment_notification()`.
3. Essa função chama `public.enqueue_ticket_notification_email(...)` com `ticket_commented`.
4. `public.enqueue_ticket_notification_email(...)` chama `public.enqueue_email(...)`.
5. `public.enqueue_email(...)` gravava o log/fila com provider e FROM antigos.
6. O worker `process-email-queue` processa a fila depois.

## Correção aplicada

Foi criada a função central de roteamento `public.resolve_email_provider(context)`.

Para contextos de aplicação/chamados, ela retorna `resend`, incluindo:

- `ticket_commented`
- `ticket_created`
- `ticket_updated`
- `ticket_closed`
- `ticket_evaluated`
- `issue_report_created`
- `admin_notification`
- `technician_notification`
- `requester_notification`

Para contextos de autenticação, ela mantém `lovable_emails`, incluindo:

- `auth`
- `signup`
- `recovery`
- `magic_link`
- `otp`

## Regra final para ticket_commented

Novos registros `ticket_commented` passam a ser enfileirados com:

- `provider = resend`
- `from_email = noreply@resend.chamado.facom.com.br`
- `from = FACOM Service Desk <noreply@resend.chamado.facom.com.br>`
- `template_name = ticket_commented`
- `context = ticket_commented`

## Worker de envio

O worker `process-email-queue` também foi ajustado para forçar Resend em contextos transacionais de aplicação. Se o Resend falhar, ele registra falha e mantém o e-mail para retry, sem fallback silencioso para Lovable Emails.

Mensagem técnica usada para falha de configuração:

`Resend API Key não configurada. Resend failed. E-mail kept in queue for retry.`

## Segurança

- Login não foi alterado.
- SSO não foi alterado.
- Recuperação de senha não foi alterada.
- Lovable Emails não foi removido.
- Nenhum dado foi apagado.
- Nenhum log foi apagado.
- Nenhuma tabela foi apagada.
- A API Key do Resend não é exposta no frontend nem nos logs.

## Evidência

Após a correção, um teste de enfileiramento retornou:

```json
{
  "status": "queued",
  "provider": "resend",
  "from": "FACOM Service Desk <noreply@resend.chamado.facom.com.br>"
}
```

Também foi validado que registros pendentes antigos de `ticket_commented` com `lovable_emails` passaram para zero.