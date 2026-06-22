// @ts-nocheck
// Edge Function: sla-classify-urgency
// Classifica a urgência de um chamado a partir de título + descrição,
// usando Lovable AI Gateway (modelo google/gemini-3-flash-preview).

import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";

// 🔒 Verifica JWT do chamador — bloqueia consumo anônimo de créditos de IA.
async function ensureAuthenticated(req: Request): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return { ok: false, status: 401, error: "Não autenticado." };
  const client = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_ANON_KEY") ?? "",
  );
  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user) return { ok: false, status: 401, error: "Token inválido." };
  return { ok: true };
}

const VALID_KEYS = ["baixa", "media", "alta", "critica"] as const;
const KEY_TO_LABEL: Record<string, string> = {
  baixa: "Baixa",
  media: "Média",
  alta: "Alta",
  critica: "Crítica",
};
const KEY_TO_HOURS: Record<string, number> = {
  baixa: 32,
  media: 16,
  alta: 8,
  critica: 2,
};

function lowConfidenceResponse(reason: string) {
  return {
    success: false,
    urgency: null,
    urgency_key: null,
    confidence: 0,
    summary: null,
    reason,
    impact_detected: null,
    suggested_sla_hours: null,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  // 🔒 Requer usuário autenticado — evita consumo indevido de créditos de IA.
  const guard = await ensureAuthenticated(req);
  if (!guard.ok) {
    return new Response(JSON.stringify({ error: guard.error }), {
      status: guard.status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!apiKey) {
      return new Response(
        JSON.stringify(lowConfidenceResponse("LOVABLE_API_KEY ausente")),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const body = await req.json().catch(() => ({}));
    const title = String(body?.title ?? "").trim();
    const description = String(body?.description ?? "").trim();
    const categoryName = body?.categoryName ?? null;
    const subcategoryName = body?.subcategoryName ?? null;

    if (!title && !description) {
      return new Response(
        JSON.stringify(lowConfidenceResponse("Sem texto suficiente para classificar")),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const systemPrompt = `Você é um analista de suporte de TI responsável por classificar urgência de chamados.
Analise o título/assunto, a descrição do problema, categoria e subcategoria, quando existirem.
Escolha apenas uma urgência entre: Baixa, Média, Alta ou Crítica.
Use Baixa para dúvidas e solicitações simples sem impacto imediato.
Use Média para impacto parcial com alternativa.
Use Alta quando usuário ou setor estiver impedido de trabalhar.
Use Crítica quando houver parada geral, vários usuários afetados, risco operacional, sistema essencial indisponível ou impacto grave.
Retorne SOMENTE JSON válido no formato:
{"urgency_key":"baixa|media|alta|critica","confidence":0.0_a_1.0,"summary":"...","reason":"...","impact_detected":"..."}
Sem markdown, sem comentários, sem texto extra.`;

    const userPrompt = `Título/Assunto: ${title || "(vazio)"}
Descrição: ${description || "(vazio)"}
Categoria: ${categoryName ?? "(não informada)"}
Subcategoria: ${subcategoryName ?? "(não informada)"}`;

    const gatewayResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": apiKey,
        "X-Lovable-AIG-SDK": "vercel-ai-sdk",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        response_format: { type: "json_object" },
        temperature: 0.2,
      }),
    });

    if (!gatewayResp.ok) {
      const errText = await gatewayResp.text().catch(() => "");
      return new Response(
        JSON.stringify(lowConfidenceResponse(`IA indisponível (${gatewayResp.status}): ${errText.slice(0, 200)}`)),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const aiJson = await gatewayResp.json();
    const content: string = aiJson?.choices?.[0]?.message?.content ?? "";

    let parsed: any = null;
    try {
      parsed = JSON.parse(content);
    } catch {
      const m = content.match(/\{[\s\S]*\}/);
      if (m) {
        try {
          parsed = JSON.parse(m[0]);
        } catch {}
      }
    }

    if (!parsed || typeof parsed !== "object") {
      return new Response(
        JSON.stringify(lowConfidenceResponse("Resposta inválida da IA")),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const rawKey = String(parsed.urgency_key ?? parsed.urgency ?? "").toLowerCase().trim();
    const normalizedKey = rawKey
      .replace("á", "a").replace("é", "e").replace("í", "i")
      .replace("ó", "o").replace("ú", "u");
    const key = (VALID_KEYS as readonly string[]).includes(normalizedKey) ? normalizedKey : null;

    if (!key) {
      return new Response(
        JSON.stringify(lowConfidenceResponse("IA não retornou urgência válida")),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const confidence = Math.max(0, Math.min(1, Number(parsed.confidence ?? 0)));

    return new Response(
      JSON.stringify({
        success: true,
        urgency: KEY_TO_LABEL[key],
        urgency_key: key,
        confidence,
        summary: parsed.summary ?? null,
        reason: parsed.reason ?? null,
        impact_detected: parsed.impact_detected ?? null,
        suggested_sla_hours: KEY_TO_HOURS[key],
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify(lowConfidenceResponse(`Erro inesperado: ${String((err as Error).message ?? err)}`)),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
