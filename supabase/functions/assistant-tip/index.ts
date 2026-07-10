// Gera uma dica curta, inteligente e não repetitiva para o mascote assistente.
// - Sem autenticação (público): não retorna dados sensíveis, só uma frase.
// - Usa Lovable AI Gateway com modelo rápido/barato.
// - Retorna também a expressão facial sugerida para sincronizar com a fala.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { buildCorsHeaders, handlePreflight } from "../_shared/cors.ts";

const MODEL = "google/gemini-2.5-flash-lite";

const EXPRESSIONS = [
  "happy", "excited", "love", "surprised", "thinking",
  "suspicious", "mischief", "wink", "kiss", "sleepy",
] as const;

type Expression = (typeof EXPRESSIONS)[number];

interface Body {
  route?: string;
  firstName?: string;
  greeting?: string; // "Bom dia" | "Boa tarde" | "Boa noite"
  recentTips?: string[]; // para evitar repetição
  contextHint?: string; // ex.: "usuário está preenchendo o campo de título"
}

function fallbackTip(b: Body): { tip: string; expression: Expression } {
  const nome = b.firstName ? `, ${b.firstName}` : "";
  return {
    tip: `${b.greeting || "Olá"}${nome}! Se travar em algo, é só me chamar. 🙂`,
    expression: "happy",
  };
}

serve(async (req) => {
  const cors = buildCorsHeaders(req);
  const pre = handlePreflight(req);
  if (pre) return pre;

  let body: Body = {};
  try {
    body = await req.json();
  } catch {
    /* corpo vazio é aceitável */
  }

  const apiKey = Deno.env.get("LOVABLE_API_KEY");
  if (!apiKey) {
    return Response.json(fallbackTip(body), { headers: cors });
  }

  const recent = (body.recentTips || []).slice(-10).map((t, i) => `${i + 1}. ${t}`).join("\n");

  const system = [
    "Você é um mascote assistente virtual chamado 'Ajudinha' dentro de um sistema corporativo de chamados (FACOM).",
    "Fale sempre em português brasileiro, com tom simpático, humano e maduro (não infantil).",
    "Gere UMA ÚNICA frase curta (máx. 110 caracteres), útil e contextual, com no máximo 1 emoji.",
    "NUNCA repita frases anteriores. Traga uma abordagem/palavras diferentes das dicas recentes.",
    "Se souber o que o usuário está fazendo, dê uma orientação prática e inteligente (não genérica).",
    "Responda APENAS em JSON válido: {\"tip\":\"...\",\"expression\":\"happy|excited|love|surprised|thinking|suspicious|mischief|wink|kiss|sleepy\"}.",
    "Escolha a expressão coerente com o tom da frase.",
  ].join(" ");

  const user = [
    `Rota atual: ${body.route || "desconhecida"}`,
    `Saudação do horário: ${body.greeting || "-"}`,
    `Primeiro nome do usuário: ${body.firstName || "-"}`,
    body.contextHint ? `Contexto: ${body.contextHint}` : "",
    recent ? `Dicas recentes (NÃO repita nem parafrasear):\n${recent}` : "",
    "Gere agora a próxima dica em JSON.",
  ].filter(Boolean).join("\n");

  try {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Lovable-API-Key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        temperature: 0.9,
        max_tokens: 120,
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

    const tip = typeof parsed?.tip === "string" ? parsed.tip.trim().slice(0, 160) : "";
    const expr = EXPRESSIONS.includes(parsed?.expression) ? (parsed.expression as Expression) : "happy";

    if (!tip) return Response.json(fallbackTip(body), { headers: cors });
    return Response.json({ tip, expression: expr }, { headers: cors });
  } catch (err) {
    console.error("assistant-tip error", err);
    return Response.json(fallbackTip(body), { headers: cors });
  }
});
