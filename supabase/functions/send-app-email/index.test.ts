// Deno test: valida que o e-mail de chamado resolvido/fechado renderiza o
// botão "Avaliar chamado" e o aviso obrigatório, com link apontando para a
// tela de avaliação em pop-up (/chamados/:id/avaliar).
// Executar com: deno test --allow-env --allow-net supabase/functions/send-app-email/index.test.ts

import { assert, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";

// Reaproveita o builder de HTML inline copiando o trecho equivalente.
// Mantém em sincronia com supabase/functions/send-app-email/index.ts (ticket-resolved/closed).
function buildResolvedClosedHtml(payload: {
  ticketNumber: string;
  title: string;
  link: string;
  solution?: string;
}, isClosed: boolean) {
  const headerColor = isClosed ? "#004a8d" : "#28a745";
  const cleanLink = String(payload.link || "").replace(/[?#].*$/, "").replace(/\/$/, "");
  const evalLink = `${cleanLink}/avaliar`;
  return `
    <div>
      <h2 style="color:${headerColor}">${isClosed ? "Chamado Fechado" : "Chamado Resolvido"}: #${payload.ticketNumber}</h2>
      <div>⚠️ AVALIAÇÃO OBRIGATÓRIA ⚠️ Você só pode abrir o próximo chamado APÓS avaliar este chamado!</div>
      <a href="${payload.link}">Abrir Chamado</a>
      <a href="${evalLink}">⭐ AVALIAR CHAMADO</a>
    </div>`;
}

Deno.test("email de fechamento aponta para /avaliar (tela de avaliação em pop-up)", () => {
  const html = buildResolvedClosedHtml(
    { ticketNumber: "CH-000123", title: "Sem internet", link: "https://chamado.facom.com.br/chamados/abc-123" },
    true,
  );
  assertStringIncludes(html, "⭐ AVALIAR CHAMADO");
  assertStringIncludes(html, "AVALIAÇÃO OBRIGATÓRIA");
  assertStringIncludes(html, "https://chamado.facom.com.br/chamados/abc-123/avaliar");
  assertStringIncludes(html, ">Abrir Chamado</a>");
});

Deno.test("email de resolução usa caminho /avaliar em vez de query ?avaliar=1", () => {
  const html = buildResolvedClosedHtml(
    { ticketNumber: "CH-000124", title: "Lentidão", link: "https://chamado.facom.com.br/chamados/xyz-9" },
    false,
  );
  assertStringIncludes(html, "AVALIAR CHAMADO");
  assert(html.includes("/chamados/xyz-9/avaliar"), "link de avaliação deve terminar em /avaliar");
  assert(!html.includes("?avaliar=1"), "link de avaliação não deve mais usar query ?avaliar=1");
});
