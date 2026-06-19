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

// Paleta oficial da FACOM (extraída de src/styles.css)
const FACOM_PALETTE = {
  orange: "#E97524",
  yellow: "#F5A623",
  blue: "#3b82f6",
  dark: "#0F172A",
  light: "#F8FAFC",
  text: "#1E293B",
  muted: "#64748B",
};

// URL base e links reais do sistema (chamado.facom.com.br)
const SYSTEM_BASE_URL = "https://chamado.facom.com.br";
const SYSTEM_LINKS = {
  dashboard: `${SYSTEM_BASE_URL}/`,
  meus_chamados: `${SYSTEM_BASE_URL}/tickets`,
  abrir_chamado: `${SYSTEM_BASE_URL}/tickets/new`,
  ticket_detalhe: `${SYSTEM_BASE_URL}/tickets/{{ticket_id}}`,
  avaliar: `${SYSTEM_BASE_URL}/tickets/{{ticket_id}}/evaluate`,
  base_conhecimento: `${SYSTEM_BASE_URL}/knowledge-base`,
  perfil: `${SYSTEM_BASE_URL}/profile`,
  notificacoes: `${SYSTEM_BASE_URL}/notifications`,
};

function systemPrompt(withAnimations: boolean): string {
  return [
    "Você é um designer SÊNIOR de e-mails transacionais para o Service Desk FACOM, em português do Brasil.",
    "Crie templates HTML profissionais, modernos, com hierarquia visual forte, microcopy clara e CTA destacado.",
    "Use SEMPRE a paleta de cores oficial da FACOM (não use outras cores como acento):",
    `  - Laranja FACOM: ${FACOM_PALETTE.orange} (primária, CTAs, destaques)`,
    `  - Amarelo FACOM: ${FACOM_PALETTE.yellow} (gradientes, alertas leves)`,
    `  - Azul FACOM:   ${FACOM_PALETTE.blue} (links, informação)`,
    `  - Texto: ${FACOM_PALETTE.text} | Secundário: ${FACOM_PALETTE.muted} | Fundo claro: ${FACOM_PALETTE.light} | Fundo escuro: ${FACOM_PALETTE.dark}`,
    "Use gradientes diagonais entre laranja→amarelo no header e botões para reforçar a marca.",
    "HTML deve ser inline-styled, auto-contido, responsivo (max-width:640px), com tabelas para compatibilidade de e-mail, sem <script>, sem fontes/CSS externos.",
    `Variáveis permitidas (use entre chaves duplas, ex.: {{ticket_number}}): ${KNOWN_VARIABLES.join(", ")}.`,
    "Inclua SEMPRE pelo menos um CTA apontando para um link REAL do sistema (use exatamente estas URLs quando aplicável):",
    `  - Detalhe do chamado: ${SYSTEM_LINKS.ticket_detalhe}`,
    `  - Meus chamados:      ${SYSTEM_LINKS.meus_chamados}`,
    `  - Abrir chamado:      ${SYSTEM_LINKS.abrir_chamado}`,
    `  - Avaliar atendimento:${SYSTEM_LINKS.avaliar}`,
    `  - Base de conhecimento:${SYSTEM_LINKS.base_conhecimento}`,
    `  - Notificações:       ${SYSTEM_LINKS.notificacoes}`,
    `  - Perfil:             ${SYSTEM_LINKS.perfil}`,
    `Use {{ticket_url}} apenas quando o template já receber essa variável; caso contrário use a URL completa acima.`,
    withAnimations
      ? [
          "ANIMAÇÕES PROFISSIONAIS habilitadas: inclua um bloco <style> no início do body com @keyframes sutis e elegantes.",
          "Padrões aceitos: fade-in-up (entrada do card), shimmer (no header com gradiente animado), pulse-glow (no botão CTA), badge-pop (no status).",
          "Duração 600–2000ms, easing ease-out, sem loops agressivos (máx 2 iterações ou pulse muito suave infinito apenas no CTA).",
          "Garanta fallback: o template deve ficar visualmente correto mesmo sem animação (clientes de e-mail antigos).",
          "Proibido: JavaScript, transform 3D pesado, animações que ocultam conteúdo por mais de 300ms.",
        ].join(" ")
      : "Não inclua animações nem <style> com @keyframes.",
    "Para cada sugestão também forneça 'writing_tips': 2 a 4 dicas curtas de escrita/microcopy aplicáveis ao template (ex.: tom, assunto alternativo, CTA mais forte).",
    "Varie significativamente o estilo entre sugestões: ex.: 1) corporativo sóbrio, 2) moderno com gradiente FACOM, 3) minimalista, 4) destaque com card de status, 5) com timeline, 6) com bloco de avaliação.",
    "Responda APENAS em JSON válido, sem comentários ou texto fora do JSON.",
    "Formato: { \"suggestions\": [{ \"event_key\": string, \"display_name\": string, \"subject\": string, \"body_html\": string, \"variables\": string[], \"rationale\": string, \"writing_tips\": string[], \"style_label\": string }] }",
    "event_key em snake_case curto, ex.: ticket_sla_warning.",
  ].join("\n");
}

function userPrompt(body: Body): string {
  const n = Math.max(1, Math.min(6, body.count ?? 4));
  if (body.mode === "new") {
    return `Gere ${n} sugestões de NOVOS templates DISTINTOS (estilos visuais diferentes, cada um rotulado em style_label) para o evento: "${body.prompt || "evento genérico do Service Desk"}". Sempre aplique a paleta FACOM e inclua CTA com link real.`;
  }
  const c = body.current!;
  return [
    `Gere ${n} sugestões para MELHORAR o template abaixo, mantendo event_key e propósito.`,
    "Aplique a paleta FACOM, melhore hierarquia, microcopy, CTA com link real do sistema e (se animações habilitadas) animações profissionais sutis.",
    "Cada sugestão deve ter um style_label diferente.",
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
