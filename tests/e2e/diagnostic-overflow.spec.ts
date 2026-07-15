import { test, expect } from "@playwright/test";

/**
 * Diagnóstico responsivo — falha se qualquer elemento estourar o viewport
 * horizontalmente em desktop, tablet ou mobile.
 *
 * Executa nos 3 projects definidos em playwright.config.ts (desktop/tablet/mobile).
 * Roda com:  bunx playwright test tests/e2e/diagnostic-overflow.spec.ts
 */
test.describe("/diagnostico-responsivo — sem overflow horizontal", () => {
  test("scrollWidth do documento não excede innerWidth", async ({ page }) => {
    await page.goto("/diagnostico-responsivo", { waitUntil: "networkidle" });
    await expect(page.getByTestId("diagnostic-root")).toBeVisible();

    const metrics = await page.evaluate(() => ({
      viewport: window.innerWidth,
      docScroll: document.documentElement.scrollWidth,
      bodyScroll: document.body.scrollWidth,
    }));

    // Tolerância de 1px para arredondamentos de sub-pixel.
    expect(metrics.docScroll, "documentElement.scrollWidth").toBeLessThanOrEqual(metrics.viewport + 1);
    expect(metrics.bodyScroll, "body.scrollWidth").toBeLessThanOrEqual(metrics.viewport + 1);
  });

  test("nenhum elemento excede a largura do viewport", async ({ page }) => {
    await page.goto("/diagnostico-responsivo", { waitUntil: "networkidle" });

    const offenders = await page.evaluate(() => {
      const vw = window.innerWidth;
      const bad: { tag: string; cls: string; right: number }[] = [];
      document.querySelectorAll<HTMLElement>("body *").forEach((el) => {
        const r = el.getBoundingClientRect();
        // Ignora elementos dentro de containers com scroll horizontal declarado
        // (ex.: .table-scroll). O overflow interno é comportamento desejado.
        const inScroller = el.closest(".table-scroll, [data-allow-x-scroll]");
        if (inScroller) return;
        if (r.width > 0 && r.right > vw + 1) {
          bad.push({ tag: el.tagName, cls: el.className?.toString().slice(0, 80) ?? "", right: r.right });
        }
      });
      return bad.slice(0, 10);
    });

    expect(offenders, `Elementos estourando viewport: ${JSON.stringify(offenders, null, 2)}`).toEqual([]);
  });
});
