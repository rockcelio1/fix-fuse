import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4";
import { enforceRateLimit } from "../_shared/rate-limit.ts";

export type GuardResult =
  | { ok: true; userId: string; isAdmin: boolean; isStaff: boolean }
  | { ok: false; status: number; error: string };

async function requireAuthLocal(
  req: Request,
  opts: { requireAdmin?: boolean; requireStaff?: boolean } = {}
): Promise<GuardResult> {
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return { ok: false, status: 401, error: "Não autenticado." };

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
  );

  const { data: userData, error: userErr } = await supabase.auth.getUser(token);
  if (userErr || !userData?.user) {
    return { ok: false, status: 401, error: "Token inválido." };
  }
  const userId = userData.user.id;

  const { data: roles } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);

  const roleSet = new Set((roles ?? []).map((r: any) => r.role));
  const isAdmin = roleSet.has("administrador");
  const isStaff = isAdmin || roleSet.has("coordenador") || roleSet.has("tecnico");

  if (opts.requireAdmin && !isAdmin) {
    return { ok: false, status: 403, error: "Acesso restrito a administradores." };
  }
  if (opts.requireStaff && !isStaff) {
    return { ok: false, status: 403, error: "Acesso restrito à equipe técnica." };
  }

  return { ok: true, userId, isAdmin, isStaff };
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-application-name",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const FALLBACK_MODEL = "google/gemini-3-flash-preview";

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const guard = await requireAuthLocal(req);
    if (!guard.ok) {
      return new Response(JSON.stringify({ error: guard.error }), {
        status: guard.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userId = guard.userId;

    // SEC-007: rate limit — 20 mensagens/min por usuário.
    const rl = await enforceRateLimit(req, {
      bucket: "chat-with-ai",
      userId,
      limit: 20,
      windowSeconds: 60,
      corsHeaders,
    });
    if (!rl.ok) return rl.response;


    const { message, history, image_url, systemPrompt: bodySystemPrompt } = await req.json();

    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const supabase = createClient(supabaseUrl, supabaseServiceRoleKey);

    const { data: aiSettings, error: settingsError } = await supabase
      .from("ai_settings")
      .select("system_prompt, active_provider, openai_api_key, openai_model, gemini_api_key, gemini_model")
      .maybeSingle();

    if (settingsError) throw settingsError;

    let reply = "";
    const defaultSystemPrompt = `Você é o Assistente Inteligente da FACOM (Central de Chamados). 
Seu objetivo é ajudar o usuário a resolver problemas técnicos simples (TI, Manutenção, Sistemas) ANTES de ele precisar abrir um chamado oficial.
Seja conciso, educado e forneça passos práticos.
Suas respostas devem ser sempre em português brasileiro.
Se o problema parecer complexo ou exigir intervenção física técnica, sugira gentilmente que ele abra o chamado.
Contexto: Sistemas FACOM, suporte interno de TI e infraestrutura corporativa.`;

    // System prompt is controlled exclusively server-side to prevent prompt-injection abuse.
    // Combine settings prompt with body prompt if provided, ensuring instructions like [SOLICITAR_APROVACAO] are respected.
    const basePrompt = aiSettings?.system_prompt || defaultSystemPrompt;
    const systemPrompt = bodySystemPrompt 
      ? `${basePrompt}\n\n[INSTRUÇÃO IMPORTANTE PARA ESTA MENSAGEM]:\n${bodySystemPrompt}`
      : basePrompt;

    const safeHistory = Array.isArray(history) ? history.slice(-12) : [];
    const messages = [
      { role: "system", content: systemPrompt },
      ...safeHistory.map((m: any) => {
        if (m.image_url) {
          return {
            role: m.role,
            content: [
              { type: "text", text: m.content || "Imagem enviada." },
              { type: "image_url", image_url: { url: m.image_url } }
            ]
          };
        }
        return { role: m.role, content: m.content };
      }),
      { 
        role: "user", 
        content: image_url ? [
          { type: "text", text: message },
          { type: "image_url", image_url: { url: image_url } }
        ] : message
      }
    ];

    // Decide which provider to use
    try {
      if (aiSettings?.active_provider === "openai" && aiSettings.openai_api_key) {
        console.log("Using User-configured OpenAI");
        const response = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${aiSettings.openai_api_key}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: aiSettings.openai_model || "gpt-4o",
            messages,
          }),
        });
        const data = await response.json();
        if (data.error) throw new Error(`OpenAI Error: ${data.error.message}`);
        reply = data.choices?.[0]?.message?.content;
      } else if (aiSettings?.active_provider === "gemini" && aiSettings.gemini_api_key) {
        console.log("Using User-configured Gemini");
        const model = aiSettings.gemini_model || "gemini-1.5-pro";
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${aiSettings.gemini_api_key}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            contents: messages.map(m => ({
              role: m.role === "assistant" ? "model" : "user",
              parts: [{ text: typeof m.content === 'string' ? m.content : JSON.stringify(m.content) }]
            })),
          }),
        });
        const data = await response.json();
        if (data.error) throw new Error(`Gemini Error: ${data.error.message}`);
        reply = data.candidates?.[0]?.content?.parts?.[0]?.text;
      }
    } catch (providerError) {
      console.error("Provider Error, falling back to Gateway:", providerError);
      // Fallback will happen below if reply is still empty
    }

    if (!reply) {
      // Fallback to Lovable AI Gateway if configured.
      console.log("No active provider with key found or provider failed, falling back to Lovable Gateway");
      const lovableApiKey = Deno.env.get("LOVABLE_API_KEY");
      if (!lovableApiKey) {
        reply = buildTicketFallbackReply(message, safeHistory);
      } else {
        const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: {
            "Lovable-API-Key": lovableApiKey,
            "X-Lovable-AIG-SDK": "edge-function-fetch",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: FALLBACK_MODEL,
            messages,
            temperature: 0.2,
            max_tokens: 700,
          }),
        });

        if (!response.ok) {
          const errText = await response.text();
          console.error(`Lovable Gateway Error: ${response.status} ${errText}`);
          reply = buildTicketFallbackReply(message, safeHistory);
        } else {
          const data = await response.json();
          reply = data.choices?.[0]?.message?.content || "";
        }
      }
    }

    if (!reply) reply = "Desculpe, não consegui processar sua dúvida agora.";

    // SAVE CONVERSATION LOG
    try {
      await supabase.from("ai_chat_logs").insert({
        user_id: userId,
        user_message: message,
        ai_response: reply,
        system_prompt: systemPrompt,
        metadata: {
          history_length: safeHistory.length,
          has_image: !!image_url,
          provider: aiSettings?.active_provider || "lovable"
        }
      });
    } catch (logError) {
      console.error("Failed to log AI conversation:", logError);
      // Don't throw, we still want to return the reply
    }

    return new Response(JSON.stringify({ reply }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("AI Function Error:", error);
    return new Response(JSON.stringify({
      reply: buildTicketFallbackReply("", []),
      fallback: true,
      error: "Falha temporária no provedor de IA.",
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

function buildTicketFallbackReply(message: string, history: any[]) {
  const lastUserMessages = [...history, { role: "user", content: message }]
    .filter((m) => m?.role === "user" && typeof m?.content === "string")
    .map((m) => m.content.trim())
    .filter(Boolean)
    .slice(-4);
  const text = lastUserMessages.join("\n").slice(0, 1200) || "Usuário solicitou abertura de chamado pelo assistente.";
  const title = text.split(/[.!?\n]/)[0]?.slice(0, 80) || "Solicitação de suporte técnico";
  return `Não consegui concluir a análise automática agora, mas preparei a abertura do chamado para não atrasar seu atendimento.\n\n[SOLICITAR_APROVACAO]\nTítulo: ${title}\nDescrição: ${text}`;
}
