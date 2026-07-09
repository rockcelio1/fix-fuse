# SEC-021 — Documentação de `verify_jwt` por Edge Function

Registro da decisão de autenticação por função. Todas as funções abaixo executam
validação de JWT ou HMAC **em código**, mesmo quando `verify_jwt = false` no
`supabase/config.toml` (exigência do sistema de chaves de assinatura).

## Convenção geral
- `verify_jwt = true` — endpoint só aceita chamadas autenticadas via Supabase Auth.
- `verify_jwt = false` — endpoint valida credencial em código: `requireAuth`
  (JWT), HMAC (`verifyHmacSignature`), token de cron (`cron-auth`) ou
  `service-role` header.

## Tabela

| Função | verify_jwt | Motivo |
| --- | --- | --- |
| `auth-v2` | false | Endpoints públicos de login/registro; valida entrada + rate limit. |
| `auth-email-hook` | false | Webhook do Auth (Lovable). Autentica via `verifyWebhookRequest`. |
| `send-app-email` | false | Chamada por cron/trigger. HMAC opcional + `service-role`. |
| `send-email` | false | Aceita `service-role`, HMAC opcional (`EDGE_HMAC_SECRET`) ou JWT válido. |
| `chat-with-ai` | false | Rate limit por usuário; exige JWT via `requireAuth`. |
| `submit-issue-report` | false | Público (form). CAPTCHA + rate limit por IP. |
| `export-system` | false | Requer perfil admin via `requireAdmin`; audita em `maintenance_audit_log`. |
| `onedrive-*` | false | `service-role` para workers + JWT para uploads interativos. |
| `process-email-queue` | false | Cron token. |
| `microsoft-graph` | false | JWT + admin. |
| `db-maintenance-exec` | false | Admin obrigatório. |
| `check-dns` | false | Admin obrigatório. |
| `sla-classify-urgency` | false | JWT obrigatório. |
| `suggest-ticket-category` | false | JWT obrigatório. |
| `notification-template-ai` | false | Admin obrigatório. |
| `backup-manager` | false | Cron token / admin. |
| `admin-create-user` | false | Admin obrigatório. |
| `ms-master-delete` | false | Admin + senha mestra (bcrypt). |
| `reprocess-notification-queue` | false | Admin obrigatório. |

## Regras
1. Toda função nova precisa entrar nesta tabela.
2. `verify_jwt = false` sem validação em código é bloqueado no code review.
3. HMAC (`EDGE_HMAC_SECRET`) é obrigatório para qualquer endpoint chamado por
   sistema externo confiável.
