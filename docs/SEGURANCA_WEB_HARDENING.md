# Endurecimento de Segurança Web — Visão Geral

Este documento descreve o endurecimento de segurança aplicado ao sistema FACOM Chamados,
de forma **cirúrgica e não destrutiva**, sem alterar layout, autenticação, Resend, Supabase,
Edge Functions, uploads ou comentários existentes.

## Escopo aplicado nesta entrega

1. **CSP em modo Report-Only** via `<meta http-equiv="Content-Security-Policy-Report-Only">`
   em `index.html`. Não bloqueia recursos — apenas registra violações no console do navegador
   para validação antes da CSP definitiva.
2. **Referrer-Policy** `strict-origin-when-cross-origin` via `<meta>`.
3. **Biblioteca utilitária de sanitização** `src/lib/security/sanitize.ts`:
   - `escapeHtml` — escape de texto para HTML cru (uso em e-mails).
   - `sanitizeRichHtml` — sanitização baseada em DOMPurify com whitelist restrita.
   - `sanitizePlainText` — remoção total de tags/atributos perigosos.
   - `isSafeUrl` — bloqueio de `javascript:`, `vbscript:` e `data:` não-imagem.
4. **Auditoria de `dangerouslySetInnerHTML`**:
   - `src/components/ui/chart.tsx` — uso seguro com CSS controlado pelo próprio código.
   - `src/routes/knowledge/$articleId.tsx` — já sanitizado com DOMPurify.

## Itens que devem ser configurados no servidor/hosting (Lovable / Cloudflare / proxy)

Os headers abaixo **não funcionam corretamente via `<meta>`** e devem ser entregues como
HTTP response headers pela camada de hosting:

```
X-Content-Type-Options: nosniff
X-Frame-Options: SAMEORIGIN
Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
Permissions-Policy: camera=(), microphone=(), geolocation=()
Content-Security-Policy: <copiar da meta após validação Report-Only>
```

## Itens já cobertos pela arquitetura atual (não exigem alteração)

- **SQL Injection**: queries são feitas via cliente Supabase tipado e RPCs com parâmetros
  nomeados. Não há concatenação SQL no frontend.
- **CSRF**: autenticação via JWT no `Authorization` header (Supabase Auth) — sem cookies
  de sessão próprios, portanto CSRF clássico não se aplica.
- **Cookies HttpOnly**: não aplicável — sessão é gerenciada pelo Supabase no cliente.
- **Validação de input no servidor**: Edge Functions usam Zod; RLS aplica autorização.
- **Output escaping**: React escapa por padrão; HTML rico é sanitizado com DOMPurify.

## Feature flags

Variáveis previstas (ainda não consumidas — placeholders para rollback futuro):
- `VITE_ENABLE_SECURITY_HARDENING`
- `VITE_ENABLE_CSP_REPORT_ONLY`
- `VITE_ENABLE_STRICT_INPUT_VALIDATION`
- `VITE_ENABLE_SECURITY_HEADERS`
- `VITE_ENABLE_CSRF_PROTECTION`

## Arquivos alterados

- `index.html` — meta CSP Report-Only + Referrer-Policy.
- `src/lib/security/sanitize.ts` — novo utilitário.
- `docs/SEGURANCA_WEB_HARDENING*.md` — documentação.

Nenhuma rota, componente de UI, fluxo de auth, e-mail, anexo ou comentário foi alterado.
