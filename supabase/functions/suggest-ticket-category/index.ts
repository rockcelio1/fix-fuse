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

    // Agrupa subcategorias por categoria para deixar claro ao modelo
    // qual subcategoria pertence a qual categoria, e força a escolha
    // simultânea de ambos (não apenas a categoria).
    const grouped = categories
      .map((c) => {
        const subs = subcategories.filter((s) => s.category_id === c.id);
        const subText = subs.length
          ? subs.map((s) => `    • ${s.name} [${s.id}]`).join("\n")
          : "    (sem subcategorias cadastradas)";
        return `- Categoria: ${c.name} [${c.id}]\n${subText}`;
      })
      .join("\n");

    const systemPrompt = `Você é um classificador de chamados de suporte de TI da FACOM.
Receberá um título/assunto e descrição. Sua tarefa é classificar em UMA categoria e UMA subcategoria existentes, usando os IDs entre colchetes.

REGRAS OBRIGATÓRIAS:
1. Escolha SEMPRE uma categoria e uma subcategoria correspondente.
2. A subcategoria DEVE pertencer à categoria escolhida (use o agrupamento abaixo).
3. Se a categoria escolhida não tiver subcategorias cadastradas, retorne subcategory_id = null.
4. Não invente nomes nem IDs.
5. Só retorne success=false se realmente não houver categoria minimamente compatível.
6. Reavalie o texto inteiro a cada chamada — pode haver mudança em título ou descrição.
7. Responda SOMENTE JSON válido, sem markdown nem comentários.

Categorias e subcategorias disponíveis:
${grouped}

Formato de resposta (JSON puro):
{"success": true|false, "category_id": "uuid"|null, "subcategory_id": "uuid"|null, "confidence": 0.0-1.0, "reason": "explicação curta em pt-BR"}`;

    const userPrompt = `Título/Assunto: ${title}${
      description ? `\n\nDescrição: ${description}` : ""
    }\n\nClassifique escolhendo categoria E subcategoria (quando houver subcategorias para aquela categoria).`;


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
    let subcategoryId: string | null = parsed.subcategory_id || null;

    const category = categories.find((c) => c.id === categoryId) || null;
    if (!category) {
      console.warn("AI did not return valid category", { parsed });
      return fail(parsed.reason || "Sem sugestão confiável.");
    }

    let subcategory =
      subcategories.find((s) => s.id === subcategoryId) || null;

    // Se a subcategoria for inválida ou pertencer a outra categoria,
    // descarta a sugestão de subcategoria e tenta uma 2ª chamada
    // pedindo APENAS a subcategoria dentro da categoria escolhida.
    if (subcategory && subcategory.category_id !== category.id) {
      console.warn("Subcategory mismatch, will re-ask", {
        subcategory_cat: subcategory.category_id,
        category: category.id,
      });
      subcategory = null;
      subcategoryId = null;
    }

    const subsOfCat = subcategories.filter(
      (s) => s.category_id === category.id,
    );

    if (!subcategory && subsOfCat.length > 0) {
      // Segunda chamada: força escolha de subcategoria dentro da categoria.
      const subOnlyList = subsOfCat
        .map((s) => `- ${s.name} [${s.id}]`)
        .join("\n");
      const subPrompt = `Dado o chamado abaixo e a categoria "${category.name}", escolha OBRIGATORIAMENTE uma subcategoria da lista. Responda SOMENTE JSON: {"subcategory_id":"uuid","reason":"curto"}.

Subcategorias permitidas:
${subOnlyList}

Chamado:
Título: ${title}${description ? `\nDescrição: ${description}` : ""}`;

      try {
        const r2 = await fetch(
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
              messages: [{ role: "user", content: subPrompt }],
              temperature: 0.1,
              max_tokens: 150,
              response_format: { type: "json_object" },
            }),
          },
        );
        if (r2.ok) {
          const d2 = await r2.json();
          const c2: string = d2?.choices?.[0]?.message?.content ?? "";
          let p2: any = null;
          try {
            p2 = JSON.parse(c2);
          } catch {
            const m = c2.match(/\{[\s\S]*\}/);
            if (m) try { p2 = JSON.parse(m[0]); } catch {}
          }
          const candidateId = p2?.subcategory_id;
          const candidate = subsOfCat.find((s) => s.id === candidateId);
          if (candidate) {
            subcategory = candidate;
            subcategoryId = candidate.id;
            console.log("Subcategory fallback picked", candidate.name);
          } else {
            console.warn("Fallback returned no valid subcategory", p2);
          }
        }
      } catch (e) {
        console.error("Subcategory fallback fetch failed", e);
      }
    }

    console.log("suggest-ticket-category result", {
      title_preview: title.slice(0, 60),
      category: category.name,
      subcategory: subcategory?.name ?? null,
      confidence,
    });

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
