import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MODEL = "google/gemini-3-flash-preview";
const MAX_TEXT = 2000;

type Category = { id: string; name: string; is_active?: boolean | null };
type Subcategory = {
  id: string;
  name: string;
  category_id: string;
  is_active?: boolean | null;
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function fail(reason: string, status = 200) {
  return json(
    {
      success: false,
      category_id: null,
      subcategory_id: null,
      confidence: 0,
      reason,
    },
    status,
  );
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405);
  }

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return json({ error: "unauthorized" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, serviceRole);

    const { data: userData, error: userErr } = await supabase.auth.getUser(
      token,
    );
    if (userErr || !userData?.user) return json({ error: "unauthorized" }, 401);

    const body = await req.json().catch(() => ({}));
    const title = String(body?.title ?? "").trim().slice(0, MAX_TEXT);
    const description = String(body?.description ?? "")
      .trim()
      .slice(0, MAX_TEXT);

    if (title.length < 5) return fail("Texto muito curto para classificar.");

    const [{ data: cats }, { data: subs }] = await Promise.all([
      supabase.from("ticket_categories").select("id, name").order("name"),
      supabase
        .from("ticket_subcategories")
        .select("id, name, category_id")
        .order("name"),
    ]);

    const categories = (cats ?? []) as Category[];
    const subcategories = (subs ?? []) as Subcategory[];
    if (categories.length === 0) return fail("Nenhuma categoria cadastrada.");

    const lovableApiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!lovableApiKey) return fail("IA indisponível (sem chave).");

    const catList = categories
      .map((c) => `- ${c.name} [${c.id}]`)
      .join("\n");
    const subList = subcategories
      .map(
        (s) =>
          `- ${s.name} [${s.id}] (categoria: ${s.category_id})`,
      )
      .join("\n");

    const systemPrompt = `Você é um classificador de chamados de suporte de TI. Receberá um título/assunto e uma lista fechada de categorias e subcategorias disponíveis. Escolha SOMENTE uma categoria e uma subcategoria existentes na lista (use os IDs entre colchetes). Não invente nomes nem IDs. A subcategoria DEVE pertencer à categoria escolhida. Se não houver segurança suficiente (confidence < 0.75), retorne success=false. Responda SOMENTE JSON válido, sem markdown.

Categorias disponíveis:
${catList}

Subcategorias disponíveis:
${subList}

Formato de resposta:
{"success": true|false, "category_id": "uuid"|null, "subcategory_id": "uuid"|null, "confidence": 0.0-1.0, "reason": "explicação curta"}`;

    const userPrompt = `Título/Assunto: ${title}${
      description ? `\n\nDescrição: ${description}` : ""
    }`;

    const ctl = new AbortController();
    const timeout = setTimeout(() => ctl.abort(), 12000);

    let aiResp: Response;
    try {
      aiResp = await fetch(
        "https://ai.gateway.lovable.dev/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Lovable-API-Key": lovableApiKey,
            "X-Lovable-AIG-SDK": "edge-function-fetch",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: MODEL,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPrompt },
            ],
            temperature: 0.1,
            max_tokens: 300,
            response_format: { type: "json_object" },
          }),
          signal: ctl.signal,
        },
      );
    } catch (e: any) {
      clearTimeout(timeout);
      console.error("AI fetch error", e);
      return fail("Falha ao consultar IA.");
    }
    clearTimeout(timeout);

    if (!aiResp.ok) {
      const t = await aiResp.text().catch(() => "");
      console.error("AI gateway error", aiResp.status, t);
      if (aiResp.status === 429) return fail("Limite de uso da IA atingido.");
      if (aiResp.status === 402) return fail("Créditos da IA esgotados.");
      return fail("IA indisponível no momento.");
    }

    const data = await aiResp.json();
    const content: string = data?.choices?.[0]?.message?.content ?? "";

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
    if (!parsed) return fail("Resposta inválida da IA.");

    const confidence = Number(parsed.confidence) || 0;
    const categoryId: string | null = parsed.category_id || null;
    const subcategoryId: string | null = parsed.subcategory_id || null;

    const category = categories.find((c) => c.id === categoryId) || null;
    const subcategory =
      subcategories.find((s) => s.id === subcategoryId) || null;

    if (!parsed.success || !category) {
      return fail(parsed.reason || "Sem sugestão confiável.");
    }
    if (subcategory && subcategory.category_id !== category.id) {
      return fail("Subcategoria não pertence à categoria sugerida.");
    }

    return json({
      success: true,
      category_id: category.id,
      category_name: category.name,
      subcategory_id: subcategory?.id ?? null,
      subcategory_name: subcategory?.name ?? null,
      confidence,
      reason: String(parsed.reason ?? ""),
    });
  } catch (e: any) {
    console.error("suggest-ticket-category error", e);
    return fail("Erro inesperado.");
  }
});
