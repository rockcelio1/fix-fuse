# Testes — Correção Resend ticket_commented

## Auditoria executada

Buscas realizadas por:

- `lovable_emails`
- `notify.chamado.facom.com.br`
- `ticket_commented`
- `enqueue_email`
- `send-email`
- `send-app-email`
- `email_send_logs`
- `email_queue`
- `notification_delivery_queue`

## Fluxo confirmado

1. Comentário salvo em `ticket_comments`.
2. Gatilho `tr_comment_notification` chama `handle_comment_notification()`.
3. `handle_comment_notification()` chama `enqueue_ticket_notification_email(...)` com `ticket_commented`.
4. `enqueue_ticket_notification_email(...)` chama `enqueue_email(...)`.
5. `enqueue_email(...)` grava log/fila.
6. `process-email-queue` envia o e-mail.

## Contagem antes da migração controlada

Registros pendentes corrigíveis encontrados:

```text
context = ticket_commented
provider = lovable_emails
status IN ('Na fila', 'pending', 'queued')
total = 12
```

## Validação após migração

Resultado após a correção:

```text
pendentes_antigos   = 0
pendentes_resend    = 12
resend_from_correto = 12
```

Após o worker processar envios aceitos pelo Resend, os logs administrativos correspondentes também foram sincronizados para `sent`, mantendo `provider = resend` e FROM correto.

## Teste de Preview executado

Foi criado um enfileiramento de teste para `ticket_commented`.

Retorno obtido:

```json
{
  "from": "FACOM Service Desk <noreply@resend.chamado.facom.com.br>",
  "status": "queued",
  "success": true,
  "provider": "resend"
}
```

Log mais recente validado:

```text
context       = ticket_commented
template_name = ticket_commented
provider      = resend
from_email    = noreply@resend.chamado.facom.com.br
status        = queued
from_header   = FACOM Service Desk <noreply@resend.chamado.facom.com.br>
```

Evento processado pelo worker validado:

```text
template_name = ticket_commented
status        = sent
provider      = resend
from_header   = FACOM Service Desk <noreply@resend.chamado.facom.com.br>
```

## Itens preservados

- Login não foi alterado.
- SSO não foi alterado.
- Recuperação de senha não foi alterada.
- E-mails de autenticação continuam separados.
- Nenhuma tabela foi apagada.
- Nenhum log foi apagado.
- Nenhum dado foi apagado.
- Não houve publicação automática em produção.

## Pendências externas

- Confirmar no painel do Resend se o domínio `resend.chamado.facom.com.br` está verificado.
- Confirmar recebimento real na caixa do destinatário após o worker processar a fila.
- A secret runtime `RESEND_API_KEY` não aparece na lista de secrets do projeto; existe chave salva em configuração externa do banco e ela foi usada como fallback pelo worker.