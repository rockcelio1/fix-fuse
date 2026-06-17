# Rollback — Correção Resend ticket_commented

## Objetivo

Orientar reversão controlada caso a correção de roteamento do `ticket_commented` precise ser desfeita.

## Quando usar

Somente se novos comentários deixarem de salvar, se a fila de e-mails parar completamente ou se houver falha crítica confirmada no roteamento.

## Estratégia de rollback

1. Restaurar a versão anterior da função `public.enqueue_email(jsonb, text)` a partir do histórico de migrações.
2. Remover ou ajustar a chamada de `public.resolve_email_provider(context)` dentro do enfileiramento.
3. Reimplantar a versão anterior do worker `process-email-queue`.
4. Não apagar logs.
5. Não apagar registros pendentes.
6. Não remover Lovable Emails.
7. Não alterar login, SSO ou recuperação de senha.

## Dados pendentes

Não é recomendado reverter os 12 registros pendentes corrigidos para `lovable_emails`, porque a regra de negócio validada exige Resend para `ticket_commented`.

Se for necessário interromper o envio temporariamente, manter os registros pendentes e corrigir a configuração do Resend, sem excluir fila/log.

## Riscos do rollback

- Comentários podem voltar a enfileirar com `provider = lovable_emails`.
- Comentários podem voltar a usar `noreply@notify.chamado.facom.com.br`.
- A separação entre e-mails de aplicação e autenticação pode voltar a ficar ambígua.

## Verificação após rollback

- Confirmar que comentários continuam sendo salvos.
- Confirmar que login funciona.
- Confirmar que SSO funciona.
- Confirmar que recuperação de senha funciona.
- Confirmar que o painel de logs abre sem erro.