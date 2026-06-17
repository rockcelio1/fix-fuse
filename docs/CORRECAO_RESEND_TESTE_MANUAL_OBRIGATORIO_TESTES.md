# Testes — Bloqueio de teste automático Resend

## Cenários validados em Preview

1. Abrir `/email` → nenhum e-mail enfileirado/enviado.
2. Salvar configuração do Resend → nenhum e-mail enfileirado/enviado.
3. Executar diagnóstico (`handleDiagnose`) → nenhum envio.
4. Tentar enfileirar manualmente com
   `{ context: 'ticket_commented', related_ticket_id: null,
   subject: 'Teste roteamento Resend ticket_commented' }`
   → retorna `{ success: false, status: 'blocked',
   reason: 'auto_test_blocked' }` e log com
   `context = resend_auto_test_blocked`, `status = blocked`.
5. Clicar **Enviar teste** sem destinatário → toast pede e-mail.
6. Clicar **Enviar teste** + **Cancelar** no modal → nenhum envio.
7. Clicar **Enviar teste** + **Sim, enviar teste** → envio pelo Resend
   com log `context = resend_manual_test`,
   `template = resend_manual_test`,
   `idempotency_key = resend_manual_test:{admin}:{timestamp}`.
8. Comentário real em chamado real → envio normal pelo Resend com
   `context = ticket_commented` e `related_ticket_id` válido.
9. Login, recuperação de senha e SSO inalterados.

## Consulta de validação
```sql
SELECT context, status, subject, created_at
FROM public.email_send_logs
WHERE created_at > now() - interval '1 hour'
ORDER BY created_at DESC;
```
