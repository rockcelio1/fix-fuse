# Changelog — Bloqueio de teste automático Resend

## 2026-06-17
- DB: `public.enqueue_email` recusa envios identificados como teste
  automático sem `manual_admin_confirmed`. Registra log
  `resend_auto_test_blocked` em vez de enfileirar.
- Frontend (`src/routes/admin.email-settings.tsx`):
  - Teste manual passa `context = resend_manual_test`,
    `idempotency_key = resend_manual_test:{admin}:{timestamp}` e
    `manual_admin_confirmed = "true"`.
  - Destinatário padrão `cpd@facom.com.br`, editável.
  - Mantido modal de confirmação.
