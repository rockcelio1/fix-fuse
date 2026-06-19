// Edge function: gera sugestões de templates de notificação usando Lovable AI.
//
// Modos:
//   - "new":     sugere 2-3 novos eventos de template, com event_key, nome,
//                assunto, HTML e variáveis usadas.
//   - "improve": sugere 2-3 melhorias para um template existente.
//
// Quando `withAnimations=true` a IA pode incluir CSS keyframes inline (sem JS)
// para animar elementos do template.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const KNOWN_VARIABLES = [
  "ticket_id","ticket_number","ticket_title","title","ticket_url","ticket_status",
  "ticket_priority","ticket_urgency","ticket_category","ticket_subcategory",
  "ticket_description","ticket_created_at","ticket_updated_at","ticket_closed_at",
  "sla_due_at","sla_status","user_name","user_email","user_department","user_location",
  "technician_name","tech_name","technician_email","author","comment_text",
  "closure_reason","resolution_text","duration","evaluation_url","rating",
  "system_name","support_email","current_date",
];

interface Body {
  mode: "new" | "improve";
  prompt?: string;             // descrição do evento desejado (modo "new")
  current?: {                  // template atual (modo "improve")
    event_key: string;
    display_name: string;
    subject: string;
    body_html: string;
    variables: string[];
  };
  withAnimations?: boolean;
  count?: number;              // quantidade de sugestões (default 2)
}

function systemPrompt(withAnimations: boolean): string {
  return [
    "Você é um designer de e-mails transacionais para um Service Desk em português do Brasil.",
    "Sugira templates HTML inline-styled (sem <script>, sem links externos de CSS).",
    "Use somente variáveis do catálogo permitido entre chaves duplas, ex.: {{ticket_number}}.",
    `Catálogo permitido: ${KNOWN_VARIABLES.join(", ")}.`,
    "O HTML deve ser auto-contido, responsivo (max-width:640px), com tipografia limpa,",
    "compatível com clientes de e-mail (use tabelas/inline-style quando necessário).",
    withAnimations
      ? "Pode incluir <style> com @keyframes inline para animar o cabeçalho/botão de forma sutil (fade-in, pulse). Nada de scripts."
      : "Não inclua animações.",
    "Responda APENAS em JSON válido, sem comentários ou texto fora do JSON.",
    "Formato: { \"suggestions\": [{ \"event_key\": string, \"display_name\": string, \"subject\": string, \"body_html\": string, \"variables\": string[], \"rationale\": string }] }",
    "event_key deve ser snake_case curto e descritivo, ex.: ticket_sla_warning.",
  ].join(" ");
}

function userPrompt(body: Body): string {
  const n = Math.max(1, Math.min(3, body.count ?? 2));
  if (body.mode === "new") {
    return `Gere ${n} sugestões de NOVOS templates para o evento descrito a seguir. Cada sugestão deve ser distinta em tom/visual. Descrição do evento: "${body.prompt || "evento genérico do Service Desk"}".`;
  }
  const c = body.current!;
  return [
    `Gere ${n} sugestões para MELHORAR o template existente abaixo, mantendo o mesmo event_key e propósito.`,
    "Melhore clareza, hierarquia visual, microcopy e call-to-action.",
    `event_key: ${c.event_key}`,
    `display_name: ${c.display_name}`,
    `subject atual: ${c.subject}`,
    `body_html atual: ${c.body_html}`,
  ].join("\n");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = (await req.json()) as Body;
    if (!body?.mode) {
      return new Response(JSON.stringify({ error: "Campo 'mode' é obrigatório." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (body.mode === "improve" && !body.current) {
      return new Response(JSON.stringify({ error: "Modo 'improve' exige 'current'." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const key = Deno.env.get("LOVABLE_API_KEY");
    if (!key) {
      return new Response(JSON.stringify({ error: "LOVABLE_API_KEY ausente." }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": key,
        "X-Lovable-AIG-SDK": "vercel-ai-sdk",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt(!!body.withAnimations) },
          { role: "user", content: userPrompt(body) },
        ],
      }),
    });

    if (aiResp.status === 429) {
      return new Response(JSON.stringify({ error: "Limite de requisições atingido. Tente novamente em instantes." }), {
        status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (aiResp.status === 402) {
      return new Response(JSON.stringify({ error: "Créditos de IA esgotados na workspace." }), {
        status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!aiResp.ok) {
      const txt = await aiResp.text();
      return new Response(JSON.stringify({ error: `Falha do gateway (${aiResp.status}): ${txt.slice(0, 300)}` }), {
        status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const json = await aiResp.json();
    const content: string = json?.choices?.[0]?.message?.content ?? "{}";
    let parsed: any = {};
    try { parsed = JSON.parse(content); } catch {
      // Tenta extrair JSON entre cercas, caso o modelo tenha incluído texto.
      const m = content.match(/\{[\s\S]*\}/);
      parsed = m ? JSON.parse(m[0]) : { suggestions: [] };
    }
    const suggestions = Array.isArray(parsed.suggestions) ? parsed.suggestions : [];
    return new Response(JSON.stringify({ suggestions, withAnimations: !!body.withAnimations }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e?.message || "Erro inesperado." }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
