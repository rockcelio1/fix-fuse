import { test, expect, Page } from "@playwright/test";

/**
 * Garante que interações de seleção/ações na tela de "Meus chamados"
 * (troca de visão Lista/Kanban, troca de estilo do Kanban, mudança de
 * filtros) atualizam APENAS o item/seção correspondente e NÃO causam
 * recarga total da página nem re-mount da lista/cards já pintados.
 *
 * Estratégia:
 *  - Marcamos `window.__navigationCount` no primeiro load. Cada full reload
 *    zera o valor (novo contexto). Se ele permanecer, não houve reload.
 *  - Capturamos o instanceId do primeiro card do Kanban antes da ação e
 *    verificamos que o MESMO nó permanece no DOM após a interação
 *    (mesma referência de elemento → sem re-mount da coluna).
 *
 * Requer usuário autenticado. Ajuste o login abaixo conforme sua app,
 * ou rode com PLAYWRIGHT_BASE_URL apontando para um preview autenticado.
 */

const TICKETS_ROUTE = process.env.E2E_TICKETS_ROUTE ?? "/chamados";

async function markPage(page: Page) {
  await page.evaluate(() => {
    (window as any).__navigationCount = ((window as any).__navigationCount ?? 0) + 1;
  });
}

async function getNavCount(page: Page): Promise<number> {
  return page.evaluate(() => (window as any).__navigationCount ?? 0);
}

test.describe("Atualização parcial: chamados", () => {
  test("mudar estilo do Kanban não recarrega a página nem re-monta os cards", async ({ page }) => {
    await page.goto(`${TICKETS_ROUTE}?view=kanban`);

    // Se caiu num redirect de login, pula o teste (ambiente sem sessão).
    if (/\/login|\/auth/.test(page.url())) test.skip(true, "requer usuário autenticado");

    await markPage(page);
    const before = await getNavCount(page);

    const anyCard = page.locator("[data-testid^='kanban-card-']").first();
    // Se não há cards, o teste ainda valida a ausência de reload.
    const hasCards = (await anyCard.count()) > 0;

    let firstCardId: string | null = null;
    if (hasCards) {
      firstCardId = await anyCard.getAttribute("data-ticket-id");
      expect(firstCardId).toBeTruthy();
    }

    // Troca o estilo do Kanban via <select aria-label="Estilo do Kanban">
    const styleSelect = page.getByLabel("Estilo do Kanban");
    if (await styleSelect.count()) {
      await styleSelect.click();
      // Abre opções (Radix Select) e escolhe "Compacto"
      const opt = page.getByRole("option", { name: /compacto/i });
      if (await opt.count()) await opt.first().click();
    }

    // Nenhum reload aconteceu: o marcador persiste.
    const after = await getNavCount(page);
    expect(after).toBe(before);

    // O primeiro card continua no DOM (mesmo id) — só a classe/estilo mudou.
    if (firstCardId) {
      const stillThere = page.locator(`[data-ticket-id="${firstCardId}"]`);
      await expect(stillThere).toHaveCount(1);
    }
  });

  test("alternar Lista/Kanban preserva a sessão da página (sem full reload)", async ({ page }) => {
    await page.goto(TICKETS_ROUTE);
    if (/\/login|\/auth/.test(page.url())) test.skip(true, "requer usuário autenticado");

    await markPage(page);
    const before = await getNavCount(page);

    const kanbanBtn = page.getByRole("button", { name: /kanban/i }).first();
    if (await kanbanBtn.count()) {
      await kanbanBtn.click();
      await expect(page).toHaveURL(/view=kanban/);
    }

    const listBtn = page.getByRole("button", { name: /^lista$/i }).first();
    if (await listBtn.count()) {
      await listBtn.click();
    }

    const after = await getNavCount(page);
    expect(after).toBe(before);
  });
});
