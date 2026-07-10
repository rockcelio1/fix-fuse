import { test, expect, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * E2E + a11y do pop-up do Chart3D.
 *
 * Objetivos cobertos:
 *  - Fechar com Esc devolve o foco ao gráfico acionador
 *  - Fechar por clique fora devolve o foco ao gráfico acionador
 *  - Nenhuma navegação para /chamados (nem /meus-chamados) ocorre ao interagir
 *  - axe-core sem violações "serious"/"critical" nos dois pop-ups
 *  - Rodado em desktop, tablet e mobile via projects do playwright.config.ts
 *
 * Pré-requisito: existir uma rota autenticada com Chart3D visível.
 * Ajuste CHART_ROUTE conforme sua app (ex.: "/dashboard").
 */
const CHART_ROUTE = process.env.E2E_CHART_ROUTE ?? "/dashboard";

async function openBigPopup(page: Page) {
  const trigger = page.getByTestId("chart3d-trigger").first();
  await expect(trigger).toBeVisible();
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByTestId("chart3d-big-dialog");
  await expect(dialog).toBeVisible();
  return { trigger, dialog };
}

async function assertNoTicketsNavigation(page: Page) {
  const url = new URL(page.url());
  expect(url.pathname).not.toMatch(/\/(meus-)?chamados/i);
}

async function runAxe(page: Page, rootTestId: string) {
  const results = await new AxeBuilder({ page })
    .include(`[data-testid="${rootTestId}"]`)
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();

  const blocking = results.violations.filter((v) =>
    ["serious", "critical"].includes(v.impact ?? ""),
  );
  expect(
    blocking,
    `Violações axe em ${rootTestId}:\n${JSON.stringify(blocking, null, 2)}`,
  ).toEqual([]);
}

test.describe("Chart3D popup — foco, navegação e a11y", () => {
  test.beforeEach(async ({ page }) => {
    const navSpy: string[] = [];
    page.on("framenavigated", (f) => navSpy.push(f.url()));
    (page as any).__navSpy = navSpy;
    await page.goto(CHART_ROUTE, { waitUntil: "networkidle" });
  });

  test("Esc fecha o pop-up e devolve o foco ao gráfico", async ({ page }) => {
    const { trigger } = await openBigPopup(page);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("chart3d-big-dialog")).toBeHidden();

    // Foco volta ao trigger
    await expect(trigger).toBeFocused();

    // Nunca navegou para /chamados
    const navs: string[] = (page as any).__navSpy;
    expect(navs.some((u) => /\/(meus-)?chamados/i.test(u))).toBe(false);
    await assertNoTicketsNavigation(page);
  });

  test("Clique fora fecha o pop-up e devolve o foco ao gráfico", async ({ page }) => {
    const { trigger } = await openBigPopup(page);

    // Radix Dialog fecha com clique no overlay
    await page.mouse.click(4, 4);
    await expect(page.getByTestId("chart3d-big-dialog")).toBeHidden();

    await expect(trigger).toBeFocused();
    await assertNoTicketsNavigation(page);
  });

  test("axe-core: pop-up ampliado sem violações graves", async ({ page }) => {
    await openBigPopup(page);
    await runAxe(page, "chart3d-big-dialog");
  });

  test("axe-core: pop-up de detalhe sem violações graves", async ({ page }) => {
    await openBigPopup(page);

    // Abre o detalhe do primeiro item pela lista acessível
    const firstItem = page
      .getByTestId("chart3d-big-dialog")
      .getByRole("button", { name: /por cento\.?/i })
      .first();
    await firstItem.click();

    const detail = page.getByTestId("chart3d-detail-dialog");
    await expect(detail).toBeVisible();
    await runAxe(page, "chart3d-detail-dialog");
  });

  test("aria-live está presente no pop-up ampliado", async ({ page }) => {
    await openBigPopup(page);
    const live = page.locator('[aria-live="polite"]').first();
    await expect(live).toHaveCount(1);
  });
});
