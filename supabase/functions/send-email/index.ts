import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import * as React from 'npm:react@18.3.1';
import { renderAsync } from 'npm:@react-email/components@0.0.22';
import { notifyUser } from "../_shared/notification-helper.ts";
import { TransactionalEmail } from "../_shared/email-templates/transactional.tsx";
import { getEmailProviderConfig, sendViaSmtp, sendViaApi } from "../_shared/email-helper.ts";
import { requireAuth } from "../_shared/auth-guard.ts";
import { enforceRateLimit } from "../_shared/rate-limit.ts";
import { verifyHmacSignature } from "../_shared/hmac.ts";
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

serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req);
  const pre = handlePreflight(req);
  if (pre) return pre;

  let options: Record<string, any> = {};
  let supabase: ReturnType<typeof createClient> | null = null;

  try {
    supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Only authenticated staff may invoke the email relay directly.
    // Internal service-role callers (other edge functions) bypass this check.
    const authHeader = req.headers.get("Authorization") ?? "";
    const isServiceRole = authHeader.includes(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "___none___");

    // Lê o corpo bruto uma única vez para permitir verificação HMAC (SEC-005).
    const rawBody = await req.text();

    // SEC-005: HMAC opcional. Só ativa se EDGE_HMAC_SECRET estiver configurado
    // (fail-safe: não quebra callers legítimos até o secret ser provisionado).
    // Chamadas com service-role bypassam (invocação interna entre functions).
    if (!isServiceRole) {
      const hmac = await verifyHmacSignature(req, rawBody);
      if (!hmac.ok) {
        return new Response(JSON.stringify({ success: false, error: hmac.error }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: hmac.status,
        });
      }
    }

    let rateLimitUserId: string | null = null;
    if (!isServiceRole) {
      const guard = await requireAuth(req, { requireStaff: true });
      if (!guard.ok) {
        return new Response(JSON.stringify({ success: false, error: guard.error }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: guard.status,
        });
      }
      rateLimitUserId = guard.userId;

      // SEC-007: rate limit — 30 envios/min por usuário autenticado.
      const rl = await enforceRateLimit(req, {
        bucket: "send-email",
        userId: rateLimitUserId,
        limit: 30,
        windowSeconds: 60,
        supabase,
        corsHeaders,
      });
      if (!rl.ok) return rl.response;
    }

    try {
      options = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      return new Response(JSON.stringify({ success: false, error: "Corpo inválido." }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }
    const { to, type, subject: customSubject, related_user_id, code } = options;

    if (!to) {
      return new Response(JSON.stringify({ success: false, error: "Destinatário não informado" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400
      });
    }

    if (!customSubject || typeof customSubject !== "string" || !customSubject.trim()) {
      return new Response(JSON.stringify({ success: false, error: "Assunto do e-mail não informado." }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    // Tipos que exigem código de confirmação no template — nunca podem ir vazios.
    const OTP_TYPES = new Set([
      "confirmacao_cadastro",
      "recuperacao_senha",
      "codigo_confirmacao",
    ]);
    if (type && OTP_TYPES.has(type)) {
      const normalizedCode = typeof code === "string" ? code.trim() : "";
      if (!normalizedCode || !/^\d{4,8}$/.test(normalizedCode)) {
        return new Response(JSON.stringify({
          success: false,
          error: "Código de confirmação ausente ou inválido para este tipo de e-mail.",
        }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        });
      }
      options.code = normalizedCode;
    }

    const config = await getEmailProviderConfig(supabase);

    // Template rendering (simplificado para o exemplo)
    const templateProps = { ...options, siteName: config.from_name };
    const html = await renderAsync(React.createElement(TransactionalEmail, templateProps));
    const text = await renderAsync(React.createElement(TransactionalEmail, templateProps), { plainText: true });

    let result;
    if (config.provider === 'lovable') {
      // Usar fluxo existente do Lovable
      const { sendEmail: directSend } = await import("../_shared/smtp-helper.ts");
      result = await directSend({ ...options, html, text, supabaseClient: supabase });
    } else if (config.provider === 'smtp') {
      result = await sendViaSmtp({ ...options, html, text }, config);
    } else {
      result = await sendViaApi({ ...options, html, text }, config);
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200
    });

  } catch (error: any) {
    console.error("send-email unexpected error:", error);
    if (!supabase) {
      supabase = createClient(
        Deno.env.get("SUPABASE_URL") ?? "",
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
      );
    }
    await logEmailFunctionFailure(supabase, options, error);
    return new Response(JSON.stringify({
      success: false,
      error: "Não foi possível enviar o e-mail agora. O problema foi registrado e você pode tentar novamente em instantes.",
      retryable: true,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200
    });
  }
});

async function logEmailFunctionFailure(
  supabase: ReturnType<typeof createClient>,
  options: Record<string, any>,
  error: any,
) {
  const recipientEmail = typeof options?.to === "string" ? options.to : null;
  const relatedUserId = typeof options?.related_user_id === "string" ? options.related_user_id : null;
  const subject = typeof options?.subject === "string" ? options.subject : null;
  const context = typeof options?.context === "string" ? options.context : typeof options?.type === "string" ? options.type : "send_email";
  const errorMessage = error?.message || String(error);
  const details = normalizeErrorDetails(error);

  const { error: systemLogError } = await supabase.from("system_logs").insert({
    module: "email",
    event_type: "send_email_failed",
    severity: "error",
    status: "failed",
    description: errorMessage,
    user_id: relatedUserId,
    user_email: recipientEmail,
    context: {
      email_type: options?.type ?? null,
      subject,
      recipient_email: recipientEmail,
      details,
    },
  });
  if (systemLogError) console.error("send-email system log insert failed:", systemLogError);

  if (recipientEmail) {
    const { error: emailLogError } = await supabase.from("email_send_logs").insert({
      recipient_email: recipientEmail,
      email_to: recipientEmail,
      subject,
      template_name: context,
      context,
      status: "failed",
      error_message: errorMessage,
      provider: "lovable_emails",
      related_user_id: relatedUserId,
      metadata: { source: "send-email", details },
    });
    if (emailLogError) console.error("send-email email log insert failed:", emailLogError);
  }
}

function normalizeErrorDetails(error: any) {
  if (error instanceof Error) {
    return { name: error.name, message: error.message, stack: error.stack };
  }
  try {
    return JSON.parse(JSON.stringify(error));
  } catch (_error) {
    return { message: String(error) };
  }
}
