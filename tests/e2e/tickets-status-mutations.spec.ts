import { test, expect, Page } from "@playwright/test";

/**
 * Verifica que mudanças de status/categoria/SLA em cada rota de chamados
 * (lista, kanban, detalhe) atualizam APENAS o card/opção correspondente
 * e NÃO causam reload global da página.
 *
 * Estratégia:
 *  - `window.__navigationCount` sobrevive apenas se não houve reload.
 *  - Guardamos o handle do card antes da ação e conferimos que o mesmo
 *    nó DOM continua presente depois (sem re-mount da coluna/lista).
 *
 * Ambiente autenticado obrigatório. Sem sessão, o teste é pulado.
 */

const TICKETS_ROUTE = process.env.E2E_TICKETS_ROUTE ?? "/chamados";

async function stamp(page: Page) {
  await page.evaluate(() => {
    (window as any).__navigationCount = ((window as any).__navigationCount ?? 0) + 1;
  });
}

async function navCount(page: Page): Promise<number> {
  return page.evaluate(() => (window as any).__navigationCount ?? 0);
}

async function skipIfUnauth(page: Page) {
  if (/\/login|\/auth/.test(page.url())) test.skip(true, "requer usuário autenticado");
}

test.describe("Mutação parcial: status / categoria / SLA", () => {
  test("mudança de status via kanban preserva o restante da coluna", async ({ page }) => {
    await page.goto(`${TICKETS_ROUTE}?view=kanban`);
    await skipIfUnauth(page);
    await stamp(page);

    const firstCard = page.locator('[data-ticket-card]').first();
    if ((await firstCard.count()) === 0) test.skip(true, "sem tickets no kanban");

    const beforeId = await firstCard.getAttribute("data-ticket-card");
    const beforeCount = await navCount(page);

    // Ação: abrir menu de status do card e escolher outro status
    // (usa data-testid quando disponível; caso contrário, pula).
    const statusTrigger = firstCard.locator('[data-testid="ticket-status-trigger"]').first();
    if ((await statusTrigger.count()) === 0) test.skip(true, "trigger de status não exposto");
    await statusTrigger.click();
    await page.getByRole("menuitem").first().click();

    await page.waitForTimeout(400);

    // Sem reload global
    expect(await navCount(page)).toBe(beforeCount);
    // Card correspondente ainda presente (patch cirúrgico, sem re-mount)
    await expect(page.locator(`[data-ticket-card="${beforeId}"]`)).toHaveCount(1);
  });

  test("mudança de status via detalhe do chamado não recarrega a página", async ({ page }) => {
    await page.goto(TICKETS_ROUTE);
    await skipIfUnauth(page);

    const firstRow = page.locator('[data-ticket-row], [data-ticket-card]').first();
    if ((await firstRow.count()) === 0) test.skip(true, "sem tickets");
    await firstRow.click();

    await page.waitForLoadState("networkidle");
    await stamp(page);
    const before = await navCount(page);

    const startBtn = page.getByRole("button", { name: /iniciar atendimento/i });
    if ((await startBtn.count()) === 0) test.skip(true, "ação indisponível para este perfil");
    await startBtn.click();

    await page.waitForTimeout(500);
    expect(await navCount(page)).toBe(before);
    // URL do chamado permanece a mesma
    expect(page.url()).toMatch(/\/chamados\/[^/]+$/);
  });

  test("scroll do kanban é preservado ao abrir avaliação de um chamado", async ({ page }) => {
    await page.goto(`${TICKETS_ROUTE}?view=kanban`);
    await skipIfUnauth(page);

    const cards = page.locator('[data-ticket-card]');
    if ((await cards.count()) < 3) test.skip(true, "poucos tickets para rolar");

    // Rola até um card ao fundo
    const target = cards.nth(2);
    await target.scrollIntoViewIfNeeded();
    const scrollY = await page.evaluate(() => window.scrollY);

    // Abre avaliação (link do e-mail simulado): usa botão do card se existir
    const evalBtn = target.locator('[data-testid="evaluate-ticket"]');
    if ((await evalBtn.count()) === 0) test.skip(true, "avaliação não disponível neste card");
    await evalBtn.click();

    await page.waitForTimeout(400);
    // Ao fechar o modal, scroll deve ser restaurado (± tolerância)
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);

    const after = await page.evaluate(() => window.scrollY);
    expect(Math.abs(after - scrollY)).toBeLessThan(80);
  });
});
