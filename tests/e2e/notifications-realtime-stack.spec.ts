import { test, expect, type Page } from "@playwright/test";

/**
 * E2E: Notificações via Supabase Realtime
 *
 * Valida:
 *  1. Chegada em tempo real de INSERT em `in_app_notifications` (o sino recebe
 *     o payload sem refresh manual).
 *  2. Pilha central clicável — múltiplos alertas empilhados sem sobreposição,
 *     com rolagem interna e botão "OK" individual.
 *  3. Redirecionamento correto por tipo de evento (resposta, fechamento,
 *     avaliação, exclusão).
 *
 * Requisitos de execução:
 *  - Sessão Supabase gerenciada injetada (`LOVABLE_BROWSER_AUTH_STATUS=injected`)
 *    com as vars `LOVABLE_BROWSER_SUPABASE_STORAGE_KEY` e
 *    `LOVABLE_BROWSER_SUPABASE_SESSION_JSON` disponíveis.
 *  - Realtime habilitado para `public.in_app_notifications` (já é o caso via
 *    `supabase_realtime` publication).
 *
 * Sem sessão, o teste é ignorado (skip) — evita falso positivo em CI que não
 * tem o backend acoplado.
 */

const AUTH_READY = process.env.LOVABLE_BROWSER_AUTH_STATUS === "injected";

test.describe("Notificações Realtime + pilha central", () => {
  test.skip(!AUTH_READY, "Requer sessão Supabase injetada no ambiente");

  test.beforeEach(async ({ context, page }) => {
    // Restaura sessão gerenciada antes de qualquer navegação autenticada.
    const cookiesJson = process.env.LOVABLE_BROWSER_SUPABASE_COOKIES_JSON;
    if (cookiesJson) {
      const cookies = JSON.parse(cookiesJson).map((c: any) => ({
        ...c,
        url: "http://localhost:8080",
      }));
      await context.addCookies(cookies);
    }

    await page.goto("/");
    const storageKey = process.env.LOVABLE_BROWSER_SUPABASE_STORAGE_KEY!;
    const sessionJson = process.env.LOVABLE_BROWSER_SUPABASE_SESSION_JSON!;
    await page.evaluate(
      ([k, v]) => window.localStorage.setItem(k, v),
      [storageKey, sessionJson],
    );
    await page.goto("/", { waitUntil: "networkidle" });
  });

  /**
   * Insere uma notificação usando o client supabase JÁ carregado pela app
   * (mesma sessão autenticada). Garante que o INSERT passe pelas RLS do
   * usuário logado e dispare o canal Realtime que o NotificationBell escuta.
   */
  async function insertNotification(
    page: Page,
    payload: { title: string; content: string; related_id: string | null; type_id: string },
  ): Promise<string> {
    const id: string = await page.evaluate(async (p) => {
      // @ts-expect-error — helper exposto em dev; fallback para import dinâmico.
      const mod = await import("/src/integrations/supabase/client.ts");
      const supabase = mod.supabase;
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      if (!uid) throw new Error("no user");
      const { data, error } = await supabase
        .from("in_app_notifications")
        .insert({
          user_id: uid,
          title: p.title,
          content: p.content,
          related_id: p.related_id,
          type_id: p.type_id,
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      return data.id as string;
    }, payload);
    return id;
  }

  test("pilha empilha 3 alertas, mantém scroll e cada card navega ao alvo correto", async ({ page }) => {
    const fakeTicket = "00000000-0000-0000-0000-000000000abc";

    const inserted: string[] = [];
    inserted.push(
      await insertNotification(page, {
        title: "Chamado respondido",
        content: "Nova resposta no seu chamado",
        related_id: fakeTicket,
        type_id: "ticket_replied",
      }),
    );
    inserted.push(
      await insertNotification(page, {
        title: "Avaliação solicitada",
        content: "Avalie o atendimento do seu chamado",
        related_id: fakeTicket,
        type_id: "evaluation_requested",
      }),
    );
    inserted.push(
      await insertNotification(page, {
        title: "Chamado excluído",
        content: "Um dos seus chamados foi excluído",
        related_id: null,
        type_id: "ticket_deleted",
      }),
    );

    // A pilha aparece em role=alertdialog.
    const stack = page.getByRole("alertdialog");
    await expect(stack).toBeVisible({ timeout: 10_000 });
    await expect(stack).toHaveAttribute("aria-label", /3 alertas/);

    // Os três cards estão presentes simultaneamente (empilhados, sem sobreposição).
    await expect(stack.getByText("Chamado respondido")).toBeVisible();
    await expect(stack.getByText("Avaliação solicitada")).toBeVisible();
    await expect(stack.getByText("Chamado excluído")).toBeVisible();

    // Container tem overflow-y auto — valida rolagem interna quando extrapolar.
    const scrollable = await stack.evaluate((el) => {
      const inner = el.querySelector("[class*='overflow-y-auto']");
      return !!inner;
    });
    expect(scrollable).toBe(true);

    // Clique no card de avaliação → /chamados/:id/avaliar
    await stack.getByText("Avaliação solicitada").click();
    await expect(page).toHaveURL(new RegExp(`/chamados/${fakeTicket}/avaliar`));

    // Card removido da pilha; restantes seguem visíveis.
    await expect(page.getByText("Avaliação solicitada")).toHaveCount(0);

    // Clique no card de resposta → /chamados/:id
    await page.getByText("Chamado respondido").click();
    await expect(page).toHaveURL(new RegExp(`/chamados/${fakeTicket}(?!/avaliar)`));

    // Card de exclusão sem related_id → /chamados
    await page.getByText("Chamado excluído").click();
    await expect(page).toHaveURL(/\/chamados($|\?)/);

    // Limpeza: remove os inserts de teste.
    await page.evaluate(async (ids) => {
      const mod = await import("/src/integrations/supabase/client.ts");
      await mod.supabase.from("in_app_notifications").delete().in("id", ids);
    }, inserted);
  });

  test('botão "OK" descarta o alerta sem navegar', async ({ page }) => {
    const id = await insertNotification(page, {
      title: "Chamado fechado",
      content: "Chamado marcado como resolvido",
      related_id: "00000000-0000-0000-0000-000000000def",
      type_id: "ticket_closed",
    });

    const stack = page.getByRole("alertdialog");
    await expect(stack).toBeVisible({ timeout: 10_000 });
    const urlBefore = page.url();

    await stack.getByRole("button", { name: /descartar alerta|^OK$/i }).first().click();
    await expect(stack).toBeHidden();
    expect(page.url()).toBe(urlBefore);

    await page.evaluate(async (nid) => {
      const mod = await import("/src/integrations/supabase/client.ts");
      await mod.supabase.from("in_app_notifications").delete().eq("id", nid);
    }, id);
  });
});
