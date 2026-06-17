# Rollback — Endurecimento de Segurança Web

Reversão completa em menos de 2 minutos, sem impacto em dados, auth ou e-mails.

## Passos

1. **Remover meta CSP e Referrer-Policy** em `index.html`:
   - Apagar as linhas:
     ```html
     <meta http-equiv="Content-Security-Policy-Report-Only" content="..." />
     <meta name="referrer" content="strict-origin-when-cross-origin" />
     ```

2. **Remover utilitário de sanitização** (opcional — não é usado em produção ainda):
   - `rm src/lib/security/sanitize.ts`

3. **Remover documentação** (opcional):
   - `rm docs/SEGURANCA_WEB_HARDENING*.md`

## Garantias do rollback

- Nenhuma migração foi criada.
- Nenhuma tabela, RLS ou Edge Function foi alterada.
- Nenhuma rota ou componente de UI foi tocado.
- Login, SSO, recuperação de senha, Resend, anexos e comentários permanecem idênticos.
- Não há feature flag obrigatória — código existente não depende dos novos arquivos.
