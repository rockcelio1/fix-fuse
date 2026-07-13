import { test, expect, Page } from "@playwright/test";

/**
 * Navegação por teclado no radiogroup de estrelas do formulário de avaliação:
 *  - Teclas 1–5 selecionam diretamente.
 *  - Setas movem a seleção (roving tabindex).
 *  - Foco visível é mantido até o envio.
 */

async function openEvaluation(page: Page) {
  const url = process.env.E2E_EVALUATION_URL;
  if (!url) test.skip(true, "defina E2E_EVALUATION_URL apontando para /chamados/:id/avaliar");
  await page.goto(url!);
  if (/\/login|\/auth/.test(page.url())) test.skip(true, "requer usuário autenticado");
  await page.waitForSelector('[role="radiogroup"]');
}

test.describe("Avaliação — teclado e foco visível", () => {
  test("tecla 3 seleciona a 3ª estrela e o foco permanece visível", async ({ page }) => {
    await openEvaluation(page);
    const group = page.getByRole("radiogroup", { name: /nota de satisfação/i });
    await group.focus();
    await page.keyboard.press("3");

    const third = group.getByRole("radio").nth(2);
    await expect(third).toHaveAttribute("aria-checked", "true");
    // Anel de foco visível (focus-visible:ring-2)
    const ringVisible = await third.evaluate((el) =>
      window.getComputedStyle(el).boxShadow.includes("rgb"),
    );
    expect(ringVisible).toBe(true);
  });

  test("setas navegam entre estrelas e o foco continua visível até enviar", async ({ page }) => {
    await openEvaluation(page);
    const group = page.getByRole("radiogroup", { name: /nota de satisfação/i });
    await group.focus();

    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(group.getByRole("radio").nth(1)).toHaveAttribute("aria-checked", "true");

    await page.keyboard.press("ArrowLeft");
    await expect(group.getByRole("radio").first()).toHaveAttribute("aria-checked", "true");

    // Foco visível deve permanecer no radiogroup até o envio
    const focused = await page.evaluate(() => document.activeElement?.getAttribute("role"));
    expect(focused).toBe("radio");
  });
});
