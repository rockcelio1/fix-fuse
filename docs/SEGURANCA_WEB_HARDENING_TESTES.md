# Testes — Endurecimento de Segurança Web

Executar em **Preview** antes de qualquer promoção.

## 1. CSP Report-Only
- [ ] Abrir o DevTools → Console. Navegar pelas telas principais (Login, Dashboard,
  Abertura de Chamado, Comentário, Anexos, Admin → E-mail).
- [ ] Verificar se aparecem mensagens `[Report Only] Refused to ...`. Cada violação deve
  ser avaliada antes de ativar a CSP definitiva no servidor.

## 2. Funcionalidades críticas (regressão)
- [ ] Login com e-mail/senha.
- [ ] Login SSO (Microsoft).
- [ ] Recuperação de senha.
- [ ] Refresh de sessão (F5 em rota autenticada).
- [ ] Abrir chamado.
- [ ] Comentar chamado (verifica fluxo Resend `ticket_commented`).
- [ ] Upload de anexo.
- [ ] Receber notificação in-app.
- [ ] Acessar Dashboard e relatórios.

## 3. XSS (verificação defensiva)
- [ ] Criar comentário com `<script>alert(1)</script>` — o texto deve aparecer escapado.
- [ ] Criar comentário com `<img src=x onerror=alert(1)>` — sem execução.
- [ ] Criar link `javascript:alert(1)` — não deve ser clicável como script.

## 4. Mobile e responsividade
- [ ] Testar Preview em viewport mobile.
- [ ] Confirmar que nada foi visualmente alterado.

## 5. Headers HTTP (pós-deploy no hosting)
- [ ] `curl -I https://chamado.facom.com.br` e validar presença de:
  `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, `Permissions-Policy`.

## Resultado esperado

Nenhuma regressão funcional. CSP em Report-Only não bloqueia nada. Helpers de sanitização
disponíveis para uso futuro.
