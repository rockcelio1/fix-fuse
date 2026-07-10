import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4";
// CORS com allowlist (SEC-006). Inline por compatibilidade de bundler.
const _ALLOWED_ORIGINS = ["https://chamado.facom.com.br", "https://fix-fuse.lovable.app"];
const _ALLOWED_PATTERNS = [
  /^https:\/\/[a-z0-9-]+--70461f36-ead0-4243-9c7b-236d49c91ca4\.lovable\.app$/i,
  /^https:\/\/id-preview--70461f36-ead0-4243-9c7b-236d49c91ca4\.lovable\.app$/i,
];
function buildCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin");
  const allowed = !!origin && (_ALLOWED_ORIGINS.includes(origin) || _ALLOWED_PATTERNS.some((r) => r.test(origin)));
  return {
    "Access-Control-Allow-Origin": allowed ? (origin as string) : _ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-application-name",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
function handlePreflight(req: Request): Response | null {
  return req.method === "OPTIONS" ? new Response("ok", { headers: buildCorsHeaders(req) }) : null;
}

const VALID_PRIORITIES = new Set(["baixa", "media", "alta", "critica"]);

serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req);
  const pre = handlePreflight(req);
  if (pre) return pre;
  if (req.method !== "POST") {
    return json({ success: false, error: "Método não permitido." }, 405, corsHeaders);
  }

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return json({ success: false, error: "Sessão expirada. Entre novamente." }, 401, corsHeaders);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    const user = userData?.user;
    if (userError || !user) return json({ success: false, error: "Sessão inválida. Entre novamente." }, 401, corsHeaders);

    const body = await req.json().catch(() => ({}));
    const title = cleanText(body.title, 120);
    const description = cleanText(body.description, 3000);
    const reportType = cleanText(body.report_type, 80) || "erro_sistema";
    const priority = VALID_PRIORITIES.has(body.priority) ? body.priority : "media";
    const clientRequestId = isUuid(body.client_request_id) ? body.client_request_id : null;

    if (title.length < 5) return json({ success: false, error: "Informe um título com pelo menos 5 caracteres." }, 400, corsHeaders);
    if (wordCount(description) < 10) return json({ success: false, error: "Descreva o problema com pelo menos 10 palavras." }, 400, corsHeaders);

    // Idempotência: se já existe relato com esse client_request_id para este usuário, devolve-o
    if (clientRequestId) {
      const { data: existing } = await supabase
        .from("system_issue_reports")
        .select("id")
        .eq("reporter_user_id", user.id)
        .eq("client_request_id", clientRequestId)
        .maybeSingle();
      if (existing?.id) {
        return json({ success: true, reportId: existing.id, deduplicated: true }, 200, corsHeaders);
      }
    }

    const profile = await getProfile(supabase, user.id);
    const reportPayload = {
      reporter_user_id: user.id,
      reporter_name: cleanText(body.reporter_name, 160) || profile?.full_name || user.email || null,
      reporter_email: (user.email ?? cleanText(body.reporter_email, 160)) || null,
      reporter_role: cleanText(body.reporter_role, 80) || null,
      report_type: reportType,
      title,
      description,
      priority,
      status: "novo",
      current_route: cleanText(body.current_route, 500) || null,
      current_url: cleanText(body.current_url, 1000) || null,
      screen_name: cleanText(body.screen_name, 200) || null,
      browser: cleanText(body.browser, 80) || null,
      device: cleanText(body.device, 80) || null,
      operating_system: cleanText(body.operating_system, 80) || null,
      screen_resolution: cleanText(body.screen_resolution, 40) || null,
      app_version: cleanText(body.app_version, 40) || null,
      client_request_id: clientRequestId,
    };

    let report: { id: string } | null = null;
    {
      const { data, error: insertError } = await supabase
        .from("system_issue_reports")
        .insert(reportPayload)
        .select("id")
        .single();
      if (insertError) {
        // Conflito de idempotência (race condition): recupera o existente
        if (clientRequestId && (insertError.code === "23505" || /duplicate key/i.test(insertError.message))) {
          const { data: existing } = await supabase
            .from("system_issue_reports")
            .select("id")
            .eq("reporter_user_id", user.id)
            .eq("client_request_id", clientRequestId)
            .maybeSingle();
          if (existing?.id) {
            return json({ success: true, reportId: existing.id, deduplicated: true }, 200, corsHeaders);
          }
        }
        throw insertError;
      }
      report = data;
    }
    if (!report) throw new Error("Falha ao criar relato.");


    await Promise.allSettled([
      supabase.from("system_issue_report_history").insert({
        report_id: report.id,
        event_type: "report_created",
        description: `Relato criado por ${reportPayload.reporter_name ?? "usuário"}`,
        new_value: "novo",
        created_by: user.id,
      }),
      supabase.from("system_logs").insert({
        module: "issue_reports",
        event_type: "issue_report_created",
        severity: "info",
        status: "success",
        description: `Relato "${title}" enviado por ${reportPayload.reporter_email}`,
        user_id: user.id,
        user_email: reportPayload.reporter_email,
        payload: { report_id: report.id, type: reportType, priority, route: reportPayload.current_route },
      }),
      fanOutIssueReportNotifications(supabase, {
        reportId: report.id,
        title,
        description,
        priority,
        reporterName: reportPayload.reporter_name,
        reporterEmail: reportPayload.reporter_email,
        route: reportPayload.current_route,
      }),
    ]);


    return json({ success: true, reportId: report.id }, 200, corsHeaders);
  } catch (error) {
    console.error("submit-issue-report error:", error);
    return json({ success: false, error: "Não foi possível enviar o relato agora. Tente novamente em instantes." }, 200, corsHeaders);
  }
});

function json(payload: Record<string, unknown>, status = 200, corsHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function cleanText(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function wordCount(value: string) {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

async function getProfile(supabase: ReturnType<typeof createClient>, userId: string) {
  const { data } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .maybeSingle();
  return data as { full_name?: string | null } | null;
}

function isUuid(value: unknown): value is string {
  return typeof value === "string"
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/**
 * Fan-out do relato para administradores e técnicos:
 *  - cria notificação in-app (in_app_notifications) para cada destinatário;
 *  - dispara e-mail via send-email (service-role bypassa HMAC/rate-limit);
 *  - registra falhas em system_logs sem bloquear o envio do relato.
 */
async function fanOutIssueReportNotifications(
  supabase: ReturnType<typeof createClient>,
  input: {
    reportId: string;
    title: string;
    description: string;
    priority: string;
    reporterName: string | null;
    reporterEmail: string | null;
    route: string | null;
  },
) {
  try {
    const { data: roleRows, error: rolesError } = await supabase
      .from("user_roles")
      .select("user_id")
      .in("role", ["administrador", "tecnico"]);
    if (rolesError) throw rolesError;

    const userIds = Array.from(new Set((roleRows ?? []).map((r: any) => r.user_id).filter(Boolean)));
    if (userIds.length === 0) return;

    const { data: profileRows, error: profilesError } = await supabase
      .from("profiles")
      .select("id, email, full_name, is_active")
      .in("id", userIds);
    if (profilesError) throw profilesError;

    const unique = new Map<string, { id: string; email: string | null; name: string | null }>();
    for (const p of profileRows ?? []) {
      if ((p as any).is_active === false) continue;
      unique.set((p as any).id, { id: (p as any).id, email: (p as any).email ?? null, name: (p as any).full_name ?? null });
    }


    const subject = `Novo relato de problema — ${input.title}`;
    const inAppRows = [...unique.values()].map((r) => ({
      user_id: r.id,
      title: "Novo relato de problema",
      content: `${input.reporterName ?? "Usuário"}: ${input.title} (prioridade ${input.priority})`,
      type_id: "issue_report",
      related_id: input.reportId,
    }));
    if (inAppRows.length > 0) {
      await supabase.from("in_app_notifications").insert(inAppRows);
    }

    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    await Promise.allSettled(
      [...unique.values()]
        .filter((r) => !!r.email)
        .map((r) =>
          supabase.functions.invoke("send-email", {
            body: {
              to: r.email,
              type: "relato_problema",
              subject,
              name: r.name ?? "equipe",
              requester_name: input.reporterName ?? undefined,
              priority: input.priority,
              report_title: input.title,
              report_description: input.description,
              report_route: input.route ?? undefined,
              report_id: input.reportId,
              related_user_id: r.id,
            },
            headers: { Authorization: `Bearer ${serviceKey}` },
          }),
        ),
    );
  } catch (err) {
    console.error("[submit-issue-report] fan-out failed:", err);
    await supabase.from("system_logs").insert({
      module: "issue_reports",
      event_type: "issue_report_fanout_failed",
      severity: "warning",
      status: "failed",
      description: (err as Error)?.message ?? "Falha no fan-out do relato",
      payload: { report_id: input.reportId },
    });
  }
}

