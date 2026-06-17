# Changelog — Endurecimento de Segurança Web

## 2026-06-17

### Adicionado
- `index.html`: meta tag `Content-Security-Policy-Report-Only` cobrindo Supabase, Resend,
  gateway de conectores Lovable, fontes Google e storage GCS.
- `index.html`: meta `referrer` com `strict-origin-when-cross-origin`.
- `src/lib/security/sanitize.ts`: helpers `escapeHtml`, `sanitizeRichHtml`,
  `sanitizePlainText`, `isSafeUrl` baseados em DOMPurify.
- `docs/SEGURANCA_WEB_HARDENING.md`, `_CHANGELOG.md`, `_ROLLBACK.md`, `_TESTES.md`.

### Não alterado (intencional)
- Login, SSO, recuperação de senha.
- Fluxos de chamados, comentários, anexos, e-mails (Resend), notificações.
- Layout, cores, menus, componentes de UI.
- Edge Functions, RLS, migrações.
- Cookies/sessão Supabase.
