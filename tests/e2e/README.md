# Testes E2E (Playwright + axe-core)

Cobrem foco, navegação e acessibilidade dos pop-ups do `Chart3D`.

## Instalação (uma vez)

```bash
bun add -d @playwright/test @axe-core/playwright
bunx playwright install --with-deps chromium
```

## Execução

```bash
# Todas as suítes (desktop, tablet, mobile)
bunx playwright test

# Apenas um form factor
bunx playwright test --project=mobile
bunx playwright test --project=tablet
bunx playwright test --project=desktop

# Apontar para outra URL / rota do gráfico
PLAYWRIGHT_BASE_URL=http://localhost:8080 \
E2E_CHART_ROUTE=/dashboard \
bunx playwright test
```

O `playwright.config.ts` sobe `bun run dev` automaticamente (`reuseExistingServer: true`).
Defina `PLAYWRIGHT_SKIP_WEBSERVER=1` para desativar.

## O que é validado

- **Foco no trigger**: fechar com `Esc` e com clique fora devolve o foco ao gráfico.
- **Sem redirecionamento**: nenhuma navegação para `/chamados` ou `/meus-chamados`.
- **axe-core**: sem violações `serious`/`critical` (WCAG 2.0/2.1 A e AA) nos dois pop-ups.
- **aria-live**: região de anúncios presente no pop-up ampliado.
- **Responsividade**: mesma suíte roda em desktop, tablet e mobile via `projects`.
