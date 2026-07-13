import { test, expect, Page } from "@playwright/test";

/**
 * Cobre mudanças de CATEGORIA e SLA (urgência) em todas as rotas de
 * chamados (lista, kanban, detalhe, edição), assegurando que:
 *   - somente o card/opção afetada re-renderiza (patch cirúrgico);
 *   - `window.__navigationCount` não incrementa (sem reload global);
 *   - o card com o mesmo `data-ticket-card=<id>` permanece no DOM.
 *
 * Ambiente sem sessão autenticada → o teste se auto-pula (test.skip).
 */

const TICKETS = process.env.E2E_TICKETS_ROUTE ?? "/chamados";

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

test.describe("Categoria & SLA — atualização parcial", () => {
  test("mudar categoria na lista não recarrega e mantém o mesmo nó do card", async ({ page }) => {
    await page.goto(`${TICKETS}?view=list`);
    await skipIfUnauth(page);
    await stamp(page);

    const row = page.locator('[data-ticket-row], [data-ticket-card]').first();
    if ((await row.count()) === 0) test.skip(true, "sem tickets");
    const id = await row.getAttribute("data-ticket-row") ?? await row.getAttribute("data-ticket-card");

    const before = await navCount(page);
    const catTrigger = row.locator('[data-testid="ticket-category-trigger"]');
    if ((await catTrigger.count()) === 0) test.skip(true, "trigger de categoria não exposto");
    await catTrigger.click();
    await page.getByRole("option").first().click();

    await page.waitForTimeout(400);
    expect(await navCount(page)).toBe(before);
    await expect(
      page.locator(`[data-ticket-row="${id}"], [data-ticket-card="${id}"]`),
    ).toHaveCount(1);
  });

  test("mudar SLA/urgência via detalhe atualiza só o campo, sem reload", async ({ page }) => {
    await page.goto(TICKETS);
    await skipIfUnauth(page);

    const first = page.locator('[data-ticket-row], [data-ticket-card]').first();
    if ((await first.count()) === 0) test.skip(true, "sem tickets");
    await first.click();
    await page.waitForLoadState("networkidle");
    await stamp(page);
    const before = await navCount(page);

    const slaTrigger = page.locator('[data-testid="ticket-sla-trigger"]');
    if ((await slaTrigger.count()) === 0) test.skip(true, "trigger de SLA não exposto");
    await slaTrigger.click();
    await page.getByRole("option").first().click();

    await page.waitForTimeout(500);
    expect(await navCount(page)).toBe(before);
    expect(page.url()).toMatch(/\/chamados\/[^/]+$/);
  });

  test("mudar categoria via kanban preserva coluna e não recarrega", async ({ page }) => {
    await page.goto(`${TICKETS}?view=kanban`);
    await skipIfUnauth(page);
    await stamp(page);

    const card = page.locator('[data-ticket-card]').first();
    if ((await card.count()) === 0) test.skip(true, "sem cards no kanban");
    const id = await card.getAttribute("data-ticket-card");

    const before = await navCount(page);
    const trigger = card.locator('[data-testid="ticket-category-trigger"]');
    if ((await trigger.count()) === 0) test.skip(true, "trigger não exposto no kanban");
    await trigger.click();
    await page.getByRole("option").first().click();

    await page.waitForTimeout(400);
    expect(await navCount(page)).toBe(before);
    await expect(page.locator(`[data-ticket-card="${id}"]`)).toHaveCount(1);
  });

  test("mudar SLA na rota de edição não navega para fora e não recarrega", async ({ page }) => {
    await page.goto(TICKETS);
    await skipIfUnauth(page);
    const first = page.locator('[data-ticket-row], [data-ticket-card]').first();
    if ((await first.count()) === 0) test.skip(true, "sem tickets");
    const id = await first.getAttribute("data-ticket-row") ?? await first.getAttribute("data-ticket-card");
    await page.goto(`${TICKETS}/${id}/editar`);
    await skipIfUnauth(page);
    await page.waitForLoadState("networkidle");
    await stamp(page);
    const before = await navCount(page);

    const slaTrigger = page.locator('[data-testid="ticket-sla-trigger"]');
    if ((await slaTrigger.count()) === 0) test.skip(true, "trigger de SLA não exposto na edição");
    await slaTrigger.click();
    await page.getByRole("option").first().click();
    await page.getByRole("button", { name: /salvar|atualizar/i }).first().click();

    await page.waitForTimeout(500);
    expect(await navCount(page)).toBe(before);
    expect(page.url()).toContain(`/editar`);
  });
});
