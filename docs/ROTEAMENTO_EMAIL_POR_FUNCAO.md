# Roteamento de E-mail por Função — Auditoria, Reprocessamento e Rollback

## 1. Objetivo

Centralizar o provedor de e-mail (Resend, Lovable/Auth, SMTP, Desativado) por
função do sistema (`ticket_commented`, `ticket_created`, `recovery`, etc.),
auditando toda alteração e oferecendo reprocessamento manual idempotente de
falhas, sem afetar autenticação.

## 2. Componentes

| Camada | Item | Função |
|---|---|---|
| Banco | `email_routing_rules` | Provedor configurado por contexto |
| Banco | `email_provider_audit_logs` | Auditoria de TODAS as ações |
| Banco | `resolve_email_provider(context)` | Resolve provedor efetivo |
| Banco | `enqueue_email(message, queue)` | Único ponto de envio |
| Banco | `reprocess_email_failures_for_function(p_context)` | Reprocessa falhas (idempotente) |
| Banco | `log_email_provider_audit(...)` | Registra auditoria manual |
| Banco | Trigger `trg_audit_email_routing_rules` | Audita alterações automáticas |
| UI | `/admin/email-routing` | Matriz de roteamento + auditoria + reprocessamento |

## 3. Ações auditadas

| `action_type` | Origem | Quando ocorre |
|---|---|---|
| `provider_changed` | trigger | Admin alterou provedor de uma função |
| `enabled_toggled` | trigger | Admin ativou/desativou função |
| `manual_test_sent` | UI | Admin enviou teste manual confirmado |
| `reprocess_failures` | RPC | Admin executou reprocessamento por função |

Todos os registros guardam: `actor_user_id`, `actor_email`, `provider_effective`,
`status` (success/failed), `error_message`, `metadata`.

## 4. Idempotência do reprocessamento

`reprocess_email_failures_for_function(p_context)`:

1. Apenas administradores podem chamar (`is_admin` checado no início).
2. Busca até 200 falhas dos últimos 7 dias com `status = 'failed'` e contexto = p_context.
3. Para cada falha, calcula `idempotency_key` da própria mensagem.
4. **Antes de reenfileirar**, verifica se já existe um log com `status = 'sent'`
   e mesma `idempotency_key` para o mesmo destinatário. Se sim, **pula** e
   conta em `skipped_duplicate`.
5. Caso contrário, chama `enqueue_email(...)` mantendo a mesma `idempotency_key`
   (e portanto o `enqueue_email` também detecta duplicidades novas em 24h).
6. Sempre registra resultado em `email_provider_audit_logs` com totais.

Resultado retornado:
```json
{ "context": "ticket_commented", "requeued": 3, "skipped_duplicate": 1, "failed": 0 }
```

## 5. Changelog

| Data | Alteração |
|---|---|
| 2026-06-17 | Tabela `email_provider_audit_logs` (RLS admin-only). |
| 2026-06-17 | Trigger de auditoria em `email_routing_rules`. |
| 2026-06-17 | RPC `reprocess_email_failures_for_function`. |
| 2026-06-17 | RPC `log_email_provider_audit`. |
| 2026-06-17 | UI: botão "Reprocessar falhas" + painel de auditoria. |

## 6. Testes manuais

### 6.1 Auditoria de mudança de provedor
1. Entrar em `/admin/email-routing` como administrador.
2. Trocar o provedor de `ticket_commented` para outro valor.
3. Confirmar no diálogo (se exigido).
4. Verificar que apareceu uma linha em "Auditoria" com `action_type =
   provider_changed`, provedor antigo riscado e novo em destaque.

### 6.2 Teste manual
1. Clicar em "Testar" numa função não-auth.
2. Confirmar destinatário `cpd@facom.com.br`.
3. Esperado: toast "Teste enviado.", e linha de auditoria
   `manual_test_sent` com status `success`.
4. Se o Resend falhar, status `failed` e `error_message` aparecem.

### 6.3 Reprocessamento idempotente
1. Forçar um envio com falha (ex.: desabilitar temporariamente a chave Resend
   e disparar um comentário). Confirmar status `failed` em `email_send_logs`.
2. Restaurar a configuração.
3. Em `/admin/email-routing`, clicar "Reprocessar falhas" na função afetada.
4. Esperado: toast com totais (`requeued`, `skipped_duplicate`, `failed`).
5. Clicar novamente em "Reprocessar falhas". Esperado: `requeued = 0` (todos
   já foram enviados; idempotência funcionando).

### 6.4 Não afeta autenticação
1. Funções marcadas `is_auth_related = true` (`recovery`, `signup`, etc.)
   têm os botões "Testar" e "Reprocessar" desabilitados.
2. Login, recuperação de senha e SSO continuam funcionando com Lovable/Auth.

## 7. Guia de rollback

O rollback é seguro porque a auditoria **não substitui** o caminho de envio.

### 7.1 Reverter uma alteração específica
1. Abrir `/admin/email-routing`.
2. Na auditoria, localizar a linha `provider_changed` indesejada.
3. Voltar o provedor da função para o valor `old_provider` mostrado.
4. O trigger registrará automaticamente o "desfazer".

### 7.2 Desabilitar reprocessamento (emergência)
Executar no banco como administrador:
```sql
REVOKE EXECUTE ON FUNCTION public.reprocess_email_failures_for_function(text)
  FROM authenticated;
```
A UI continuará funcionando, mas o botão retornará "Apenas administradores".
Para reativar:
```sql
GRANT EXECUTE ON FUNCTION public.reprocess_email_failures_for_function(text)
  TO authenticated;
```

### 7.3 Reverter completamente este pacote
```sql
DROP TRIGGER IF EXISTS audit_email_routing_rules_changes ON public.email_routing_rules;
DROP FUNCTION IF EXISTS public.trg_audit_email_routing_rules();
DROP FUNCTION IF EXISTS public.reprocess_email_failures_for_function(text);
DROP FUNCTION IF EXISTS public.log_email_provider_audit(text,text,text,text,text,text,jsonb);
DROP TABLE IF EXISTS public.email_provider_audit_logs;
```
**Nenhuma** dessas operações altera: `email_routing_rules`, `email_send_logs`,
`enqueue_email`, `resolve_email_provider`, login, recuperação de senha ou SSO.
O sistema volta ao comportamento anterior sem perda de funcionalidade.

## 8. O que NÃO é alterado por este pacote
- Tabelas de tickets, perfis, notificações, logs.
- Fluxos de login, signup, recuperação de senha, SSO.
- Provedores efetivos das funções (mantidos como já estavam).
- Templates, fila pgmq, cron de processamento.
