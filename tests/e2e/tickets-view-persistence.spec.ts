import { test, expect, Page } from "@playwright/test";

/**
 * Cobre:
 *  - Persistência da última visão (Lista/Kanban) sem alterar a URL após reload.
 *  - Botão "Redefinir visualização" limpa localStorage e volta ao padrão.
 */

const TICKETS = process.env.E2E_TICKETS_ROUTE ?? "/chamados";

async function skipIfUnauth(page: Page) {
  if (/\/login|\/auth/.test(page.url())) test.skip(true, "requer usuário autenticado");
}

test.describe("Meus chamados — persistência da visão", () => {
  test("kanban selecionado é restaurado após reload sem tocar a URL", async ({ page }) => {
    await page.goto(TICKETS);
    await skipIfUnauth(page);
    const urlBefore = page.url();

    await page.getByTestId("view-toggle-kanban").click();
    await expect(page.getByTestId("view-toggle-kanban")).toHaveAttribute("aria-pressed", "true");

    // URL não muda ao trocar de visão
    expect(page.url()).toBe(urlBefore);
    const saved = await page.evaluate(() => localStorage.getItem("tickets:viewMode"));
    expect(saved).toBe("kanban");

    await page.reload();
    await skipIfUnauth(page);
    // Continua em Kanban e URL permanece a original
    await expect(page.getByTestId("view-toggle-kanban")).toHaveAttribute("aria-pressed", "true");
    expect(page.url()).toBe(urlBefore);
  });

  test('"Redefinir visualização" limpa localStorage e volta para Lista', async ({ page }) => {
    await page.goto(TICKETS);
    await skipIfUnauth(page);
    await page.getByTestId("view-toggle-kanban").click();
    await page.getByTestId("view-reset").click();

    await expect(page.getByTestId("view-toggle-list")).toHaveAttribute("aria-pressed", "true");
    const cleared = await page.evaluate(() => ({
      view: localStorage.getItem("tickets:viewMode"),
      style: localStorage.getItem("tickets:kanbanStyle"),
    }));
    // Após reset o efeito de persistência re-grava "list" / "3d" (padrão);
    // o importante é que o padrão foi restaurado, não os valores antigos.
    expect(cleared.view === null || cleared.view === "list").toBe(true);
    expect(cleared.style === null || cleared.style === "3d").toBe(true);
  });
});
