import { test, expect, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * Verificação automática de contraste (WCAG AA) para os destaques da
 * avaliação e do card destacado, nos temas CLARO e ESCURO.
 *
 * Falha o job se axe reportar violação de "color-contrast" nos alvos.
 */

const EVAL_URL = process.env.E2E_EVALUATION_URL;

async function setTheme(page: Page, theme: "light" | "dark") {
  await page.emulateMedia({ colorScheme: theme });
  await page.evaluate((t) => {
    document.documentElement.classList.toggle("dark", t === "dark");
  }, theme);
}

async function auditContrast(page: Page, selector: string) {
  const result = await new AxeBuilder({ page })
    .include(selector)
    .withRules(["color-contrast"])
    .analyze();
  return result.violations;
}

test.describe("Contraste (WCAG AA) — avaliação e card destacado", () => {
  for (const theme of ["light", "dark"] as const) {
    test(`radiogroup de estrelas mantém contraste no tema ${theme}`, async ({ page }) => {
      if (!EVAL_URL) test.skip(true, "defina E2E_EVALUATION_URL");
      await page.goto(EVAL_URL!);
      if (/\/login|\/auth/.test(page.url())) test.skip(true, "requer usuário autenticado");
      await setTheme(page, theme);
      await page.waitForSelector('[role="radiogroup"]');
      const violations = await auditContrast(page, '[role="radiogroup"]');
      expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
    });

    test(`card destacado (highlight) mantém contraste no tema ${theme}`, async ({ page }) => {
      const route = process.env.E2E_TICKETS_ROUTE ?? "/chamados";
      await page.goto(`${route}?highlight=any`);
      if (/\/login|\/auth/.test(page.url())) test.skip(true, "requer usuário autenticado");
      await setTheme(page, theme);
      const highlighted = page.locator('[data-ticket-card], [data-ticket-row]').first();
      if ((await highlighted.count()) === 0) test.skip(true, "sem cards para auditar");
      const violations = await auditContrast(page, '[data-ticket-card], [data-ticket-row]');
      expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
    });
  }
});
