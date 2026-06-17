# Correção cirúrgica — Bloquear teste automático do Resend

## Problema
Um log foi registrado com:
- Assunto: `Teste roteamento Resend ticket_commented`
- Contexto: `ticket_commented`
- Idempotency key: `ticket_commented:test-routing:1781708393.067399`
- Destinatário: `cpd@facom.com.br`

O envio ocorreu sem ação do administrador, indicando uma execução de
teste automático com o contexto reservado a comentários reais de chamado.

## Causa
A função `public.enqueue_email` não diferenciava um envio real de comentário
de um envio de teste de roteamento. Qualquer chamada com `context = ticket_commented`
era aceita, mesmo sem `related_ticket_id` real ou com assunto/idempotency
key indicando teste de roteamento.

## Correção aplicada
1. **`public.enqueue_email`** agora detecta tentativas de teste automático:
   - Contextos de eventos reais (`ticket_commented`, `ticket_created`,
     `ticket_status_changed`, `ticket_closed`, `ticket_assigned`) **sem
     `related_ticket_id` válido** (`NULL` ou UUID zero) são bloqueados.
   - Assunto contendo "Teste roteamento" / "test routing" é bloqueado.
   - `idempotency_key` contendo `test-routing` é bloqueado.
   - Flag explícita `auto_test: true` é bloqueada.
   - Para permitir o envio, o chamador precisa passar
     `manual_admin_confirmed: "true"` no payload.
2. Bloqueios registram log com `context = resend_auto_test_blocked`,
   `status = blocked`, sem enviar e-mail e sem entrar na fila.
3. A tela `admin.email-settings` envia o teste manual com:
   - `templateName = resend_manual_test`
   - `context = resend_manual_test`
   - `idempotency_key = resend_manual_test:{admin_user_id}:{timestamp}`
   - `manual_admin_confirmed = "true"`
   - Destinatário editável (padrão `cpd@facom.com.br`).
   - Modal de confirmação obrigatório antes do envio.

## O que NÃO foi alterado
- Login, recuperação de senha, SSO.
- Envios reais de `ticket_commented` (continuam pelo Resend quando um
  comentário real é criado).
- DNS, secrets, fila, logs históricos.
- Nenhuma tabela ou registro foi apagado.

## Local exato
- Migration: bloqueio adicionado em `public.enqueue_email`.
- Frontend: `src/routes/admin.email-settings.tsx` (`confirmAndSendTestEmail`).
- Menu: item **E-mail** já existe em `src/App.tsx` (rota `/email`).
