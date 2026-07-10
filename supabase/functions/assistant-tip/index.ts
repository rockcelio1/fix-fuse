// Gera uma dica curta, inteligente e não repetitiva para o mascote assistente.
// - Sem autenticação (público): não retorna dados sensíveis, só uma frase.
// - Usa Lovable AI Gateway com modelo rápido/barato.
// - Retorna também a expressão facial sugerida para sincronizar com a fala.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { buildCorsHeaders, handlePreflight } from "../_shared/cors.ts";

const MODEL = "google/gemini-2.5-flash-lite";

const EXPRESSIONS = [
  "happy", "excited", "love", "surprised", "thinking",
  "suspicious", "mischief", "wink", "kiss", "sleepy", "sad",
] as const;

type Expression = (typeof EXPRESSIONS)[number];
type Role = "solicitante" | "tecnico" | "coordenador" | "administrador";
type Tone = "success" | "error" | "warning" | "info" | "tip";

interface LastEvent {
  tone?: Tone;
  message?: string;
}

interface Body {
  route?: string;
  firstName?: string;
  greeting?: string; // "Bom dia" | "Boa tarde" | "Boa noite"
  recentTips?: string[]; // para evitar repetição
  role?: Role;
  lastEvent?: LastEvent;
  contextHint?: string;
}

function roleGuide(role?: Role): string {
  switch (role) {
    case "tecnico":
      return "O usuário é TÉCNICO: fale como colega de time, foque em produtividade, priorização e resolução rápida.";
    case "coordenador":
      return "O usuário é COORDENADOR: fale como parceiro de gestão, foque em SLA, filas, indicadores e distribuição.";
    case "administrador":
      return "O usuário é ADMINISTRADOR: fale como analista sênior, foque em configuração, auditoria e saúde do sistema.";
    default:
      return "O usuário é SOLICITANTE: fale de forma acolhedora e simples, foque em como abrir/acompanhar chamados.";
  }
}

function fallbackTip(b: Body): { tip: string; expression: Expression } {
  const nome = b.firstName ? `, ${b.firstName}` : "";
  const ev = b.lastEvent;
  if (ev?.tone === "success") return { tip: `Feito${nome}! Precisa fazer mais alguma coisa?`, expression: "happy" };
  if (ev?.tone === "error")   return { tip: `Algo travou por aqui${nome}. Quer que eu te ajude a entender o motivo?`, expression: "sad" };
  if (ev?.tone === "warning") return { tip: `Fique atento${nome}: vale revisar antes de continuar.`, expression: "suspicious" };
  return { tip: `${b.greeting || "Olá"}${nome}! Se travar em algo, é só me chamar.`, expression: "happy" };
}

serve(async (req) => {
  const cors = buildCorsHeaders(req);
  const pre = handlePreflight(req);
  if (pre) return pre;

  let body: Body = {};
  try { body = await req.json(); } catch { /* corpo vazio é aceitável */ }

  const apiKey = Deno.env.get("LOVABLE_API_KEY");
  if (!apiKey) return Response.json(fallbackTip(body), { headers: cors });

  const recent = (body.recentTips || []).slice(-10).map((t, i) => `${i + 1}. ${t}`).join("\n");
  const ev = body.lastEvent;

  const system = [
    "Você é 'Ajudinha', mascote assistente do sistema corporativo de chamados FACOM.",
    "Fale sempre em português brasileiro. Tom: humano, maduro, educado, direto.",
    "Regras de estilo OBRIGATÓRIAS:",
    "- Uma única frase, no máximo 110 caracteres.",
    "- No máximo 1 emoji (ou nenhum). Sem gírias, sem exagero, sem infantilização.",
    "- Se houver um evento recente do usuário, comente-o de forma útil e faça UMA pergunta curta de ajuda coerente com esse evento.",
    "- NUNCA repita frases anteriores nem parafrasear as recentes.",
    roleGuide(body.role),
    "Responda APENAS em JSON válido: {\"tip\":\"...\",\"expression\":\"happy|excited|love|surprised|thinking|suspicious|mischief|wink|kiss|sleepy|sad\"}.",
    "Escolha a expressão coerente com o TOM da frase (sucesso→happy/excited; erro→sad/surprised; aviso→suspicious/thinking; ajuda→thinking/wink; dica→happy/mischief).",
  ].join(" ");

  const user = [
    `Rota atual: ${body.route || "desconhecida"}`,
    `Perfil: ${body.role || "solicitante"}`,
    `Saudação do horário: ${body.greeting || "-"}`,
    `Primeiro nome: ${body.firstName || "-"}`,
    ev?.message ? `Último evento (${ev.tone || "info"}): ${ev.message}` : "",
    body.contextHint ? `Contexto: ${body.contextHint}` : "",
    recent ? `Dicas recentes (NÃO repita nem parafraseie):\n${recent}` : "",
    "Gere agora a próxima fala em JSON, respeitando todas as regras.",
  ].filter(Boolean).join("\n");

  try {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Lovable-API-Key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
        temperature: 0.9,
        max_tokens: 140,
        response_format: { type: "json_object" },
      }),
    });

    if (!res.ok) {
      console.error("assistant-tip gateway error", res.status, await res.text());
      return Response.json(fallbackTip(body), { headers: cors });
    }

    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content || "";
    let parsed: any = null;
    try { parsed = JSON.parse(raw); } catch {
      const m = raw.match(/\{[\s\S]*\}/);
      if (m) { try { parsed = JSON.parse(m[0]); } catch { /* noop */ } }
    }

    let tip = typeof parsed?.tip === "string" ? parsed.tip.trim() : "";
    // Anti-repetição: se bater com algo recente, cai no fallback.
    const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
    if (tip && (body.recentTips || []).some((r) => norm(r) === norm(tip))) tip = "";
    if (tip.length > 160) tip = tip.slice(0, 157) + "…";

    const expr = EXPRESSIONS.includes(parsed?.expression) ? (parsed.expression as Expression) : "happy";
    if (!tip) return Response.json(fallbackTip(body), { headers: cors });
    return Response.json({ tip, expression: expr }, { headers: cors });
  } catch (err) {
    console.error("assistant-tip error", err);
    return Response.json(fallbackTip(body), { headers: cors });
  }
});
