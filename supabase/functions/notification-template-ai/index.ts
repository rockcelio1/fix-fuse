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
import { createClient } from "npm:@supabase/supabase-js@2";

// 🔒 Apenas administradores podem invocar — evita uso indevido de créditos de IA.
async function ensureAdmin(req: Request): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return { ok: false, status: 401, error: "Não autenticado." };
  const admin = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );
  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userData?.user) return { ok: false, status: 401, error: "Token inválido." };
  const { data: roles } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", userData.user.id);
  const isAdmin = (roles ?? []).some((r: any) => r.role === "administrador");
  if (!isAdmin) return { ok: false, status: 403, error: "Acesso restrito a administradores." };
  return { ok: true };
}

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
          "ANIMAÇÕES PROFISSIONAIS habilitadas: inclua um bloco <style> no início do body com @keyframes elegantes e criativos.",
          "Padrões aceitos: fade-in-up, shimmer, pulse-glow, badge-pop, float-3d (rotateY/translateZ leve com perspective), parallax-stars (pontos com twinkle), tilt-card (transform 3D no hover via :hover), confetti-pop, ring-glow (contorno animado em volta de um elemento — OBRIGATÓRIO em volta de TODO o texto do rodapé 'Sistema Desenvolvido por Celio (27) 99922-0732', nunca apenas em volta do nome).",
          "Pode usar transform: perspective() rotateX/rotateY/translateZ para efeito 3D leve. Evite animações que ocultem conteúdo por mais de 300ms.",
          "Garanta fallback: o template deve ficar visualmente correto mesmo sem animação (clientes de e-mail antigos).",
          "Proibido: JavaScript, vídeo, áudio, requests externas, animações que travem o cliente de e-mail.",
        ].join(" ")
      : "Não inclua animações nem <style> com @keyframes.",
    "RODAPÉ OBRIGATÓRIO em TODO template: inclua no final do body, centralizado, o texto exato 'Sistema Desenvolvido por Celio (27) 99922-0732' DENTRO de um único container (ex: <span> ou <div> inline-block com padding 8px 18px e border-radius 999px) com contorno/borda animada envolvendo TODO o texto (use @keyframes ring-glow quando animações habilitadas; senão, borda sólida 2px laranja FACOM #E97524 arredondada). NUNCA aplique a borda apenas em volta da palavra 'Celio' — a borda deve envolver a frase inteira. Responsivo: font-size clamp 11–13px, quebra natural em telas <480px.",
    "Para cada sugestão também forneça 'writing_tips': 2 a 4 dicas curtas de escrita/microcopy.",
    "DIVERSIFIQUE FORTEMENTE os estilos entre as sugestões — cada uma DEVE ter um style_label distinto escolhido entre estes temas (varie a cada execução):",
    "  • 'Corporativo Sóbrio' — minimalista, tipografia firme, sem ornamentos.",
    "  • 'Requintado Profissional' — serifa elegante, dourado/laranja, espaçamento generoso, ar de premium.",
    "  • '3D Imersivo' — cards com perspective, sombras profundas, botão com profundidade (translateZ no hover).",
    "  • 'Espacial / Cosmos' — fundo escuro com gradiente roxo/azul, estrelas (radial-gradient pontilhado) com twinkle, planetas em SVG inline, copy lúdica ('Missão recebida 🚀').",
    "  • 'Descontraído Animado' — emojis, confete CSS, microcopy bem-humorada, cores vivas dentro da paleta FACOM.",
    "  • 'Mini-Game 1min' — bloco interativo CSS-only (ex.: 'clique no botão certo' com :hover/:checked usando <input type=radio> e labels) que dura ~1 min, com instrução clara e fallback de texto.",
    "  • 'Quiz Inteligente 5Q' — até 5 perguntas curtas do cotidiano relacionadas ao chamado/atendimento, cada uma com 3 opções como <input type=radio> + <label>, mostrando feedback via :checked + ~ selector (CSS-only). Inclua um CTA de avaliação no fim.",
    "  • 'Animação Inteligente Adaptativa' — micro-interações baseadas em hover/focus, com transições suaves e revelação progressiva.",
    "Surpreenda com criatividade: copy que prende atenção em poucos segundos, e nas writing_tips inclua um elogio sincero ao destinatário (ex.: 'Obrigado pela paciência, você é peça-chave para a FACOM').",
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

  // 🔒 Apenas administradores podem gerar/melhorar templates via IA.
  const guard = await requireAuth(req, { requireAdmin: true });
  if (!guard.ok) {
    return new Response(JSON.stringify({ error: guard.error }), {
      status: guard.status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }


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
