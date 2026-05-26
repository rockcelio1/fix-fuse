import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { message, history } = await req.json();
    const lovableApiKey = Deno.env.get("LOVABLE_API_KEY");

    if (!lovableApiKey) {
      throw new Error("LOVABLE_API_KEY is not set");
    }

    const systemPrompt = `Você é o Assistente Inteligente da FACOM (Central de Chamados). 
Seu objetivo é ajudar o usuário a resolver problemas técnicos simples (TI, Manutenção, Sistemas) ANTES de ele precisar abrir um chamado oficial.
Seja conciso, educado e forneça passos práticos.
Se o problema parecer complexo ou exigir intervenção física técnica, sugira gentilmente que ele abra o chamado usando o botão "Novo Chamado".
Contexto: Sistemas FACOM, suporte interno de TI e infraestrutura corporativa.`;

    const response = await fetch("https://api.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${lovableApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini", // Use standard model via gateway
        messages: [
          { role: "system", content: systemPrompt },
          ...(history || []).map((m: any) => ({ role: m.role, content: m.content })),
          { role: "user", content: message }
        ],
      }),
    });

    const data = await response.json();
    const reply = data.choices?.[0]?.message?.content || "Desculpe, não consegui processar sua dúvida agora.";

    return new Response(JSON.stringify({ reply }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("AI Function Error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
