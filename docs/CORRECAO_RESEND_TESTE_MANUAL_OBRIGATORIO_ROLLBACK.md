# Rollback — Bloqueio de teste automático Resend

## Para reverter o bloqueio
Restaurar a versão anterior de `public.enqueue_email` (migration
`20260617145914_af555e9d-0341-4d98-88a4-07efac7591b0.sql`) executando
o `CREATE OR REPLACE FUNCTION` daquele arquivo. Nenhum dado é apagado:
o rollback apenas remove o bloco de detecção/bloqueio do teste
automático.

## Frontend
Reverter `src/routes/admin.email-settings.tsx` para a versão anterior
do `confirmAndSendTestEmail` e do estado inicial de `testEmail`.

Nenhuma tabela ou log precisa ser removido. Logs `resend_auto_test_blocked`
podem permanecer como histórico.
