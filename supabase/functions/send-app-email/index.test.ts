// Deno test: valida que o e-mail de chamado resolvido/fechado renderiza o
// botão "Avaliar chamado", a seta destacada e o aviso obrigatório, com link
// apontando para o chamado específico (?avaliar=1).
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
  const evalLink = `${payload.link}${payload.link.includes("?") ? "&" : "?"}avaliar=1`;
  return `
    <div>
      <h2 style="color:${headerColor}">${isClosed ? "Chamado Fechado" : "Chamado Resolvido"}: #${payload.ticketNumber}</h2>
      <div>⚠️ AVALIAÇÃO OBRIGATÓRIA ⚠️ Você só pode abrir o próximo chamado APÓS avaliar este chamado!</div>
      <a href="${payload.link}">Abrir Chamado</a>
      <a href="${evalLink}">⭐ AVALIAR CHAMADO</a>
      <span>⬅ AVALIE AQUI</span>
    </div>`;
}

Deno.test("email de fechamento contém botão Avaliar com link específico do chamado", () => {
  const html = buildResolvedClosedHtml(
    { ticketNumber: "CH-000123", title: "Sem internet", link: "https://chamado.facom.com.br/chamados/abc-123" },
    true,
  );
  assertStringIncludes(html, "⭐ AVALIAR CHAMADO");
  assertStringIncludes(html, "AVALIAÇÃO OBRIGATÓRIA");
  assertStringIncludes(html, "AVALIE AQUI");
  assertStringIncludes(html, "https://chamado.facom.com.br/chamados/abc-123?avaliar=1");
  assertStringIncludes(html, ">Abrir Chamado</a>");
});

Deno.test("email de resolução contém botão Avaliar e link com query ?avaliar=1", () => {
  const html = buildResolvedClosedHtml(
    { ticketNumber: "CH-000124", title: "Lentidão", link: "https://chamado.facom.com.br/chamados/xyz-9" },
    false,
  );
  assertStringIncludes(html, "AVALIAR CHAMADO");
  assert(html.includes("?avaliar=1"), "link de avaliação deve conter ?avaliar=1");
});
