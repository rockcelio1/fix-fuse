import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import * as React from "npm:react@18.3.1";
import { renderAsync } from "npm:@react-email/components@0.0.22";
import { TransactionalEmail } from "../_shared/email-templates/transactional.tsx";
import { getEmailProviderConfig, sendViaApi, sendViaSmtp } from "../_shared/email-helper.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SIGNUP_EMAIL_FALLBACK_MESSAGE =
  "Sua conta foi criada, mas não conseguimos enviar o e-mail de confirmação agora.";
const RESEND_EMAIL_FALLBACK_MESSAGE =
  "Não foi possível reenviar o código agora. Aguarde alguns minutos e tente novamente.";

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const body = await req.json();
    const { action, email, password, fullName, phone, code, role } = body;

    if (action === "register") {
      let userId: string | null = null;

      const { data: authUser, error: authError } = await supabaseClient.auth.admin.createUser({
        email,
        password,
        email_confirm: false,
        user_metadata: { full_name: fullName, phone, role },
      });

      if (authError) {
        const isExisting = (authError as any).code === "email_exists" ||
          /already.*registered|already been registered/i.test(authError.message);

        if (!isExisting) throw authError;

        const { data: list } = await supabaseClient.auth.admin.listUsers();
        const existing = list?.users?.find((u: any) => u.email?.toLowerCase() === email.toLowerCase());

        if (!existing) throw authError;

        if (existing.email_confirmed_at) {
          return new Response(
            JSON.stringify({ success: false, error: "Este e-mail já está cadastrado. Faça login ou recupere sua senha." }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        await supabaseClient.auth.admin.updateUserById(existing.id, {
          password,
          user_metadata: { full_name: fullName, phone },
        });
        userId = existing.id;
      } else {
        userId = authUser.user.id;
      }

      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

      const encoder = new TextEncoder();
      const otpData = encoder.encode(otp);
      const hashBuffer = await crypto.subtle.digest("SHA-256", otpData);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const codeHash = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

      await supabaseClient.from("email_verification_codes").insert({
        user_id: userId,
        email,
        code_hash: codeHash,
        expires_at: expiresAt,
      });

      const emailResult = await sendEmail(supabaseClient, email, fullName, otp, userId);

      return new Response(JSON.stringify({
        success: true,
        userId,
        emailSent: emailResult.success,
        warning: emailResult.success ? undefined : SIGNUP_EMAIL_FALLBACK_MESSAGE,
        nextStep: emailResult.success
          ? "Digite o código recebido no seu e-mail para confirmar a conta."
          : "Sua conta foi criada. Aguarde alguns minutos e use a opção Reenviar Código na tela de confirmação; se não chegar, acione o administrador.",
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "verify") {
      const { data: profile, error: profileError } = await supabaseClient
        .from("profiles")
        .select("id, status")
        .ilike("email", email)
        .maybeSingle();

      if (profileError || !profile) throw new Error("Usuário não encontrado.");

      const encoder = new TextEncoder();
      const otpData = encoder.encode(code);
      const hashBuffer = await crypto.subtle.digest("SHA-256", otpData);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const codeHash = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

      const { data: codeData, error: codeError } = await supabaseClient
        .from("email_verification_codes")
        .select("*")
        .eq("email", email)
        .eq("code_hash", codeHash)
        .eq("used", false)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (codeError || !codeData) {
        throw new Error("Código inválido ou expirado.");
      }

      await supabaseClient
        .from("email_verification_codes")
        .update({ used: true, used_at: new Date().toISOString() })
        .eq("id", codeData.id);

      await supabaseClient.auth.admin.updateUserById(codeData.user_id, {
        email_confirm: true,
      });

      await supabaseClient
        .from("profiles")
        .update({ 
          status: "active", 
          email_confirmed: true, 
          email_confirmed_at: new Date().toISOString() 
        })
        .eq("id", codeData.user_id);

      await supabaseClient.rpc("send_welcome_email", { p_user_id: codeData.user_id });

      await supabaseClient.from("user_audit_logs").insert({
        user_id: codeData.user_id,
        action: "email_confirmed",
        description: "E-mail confirmado via código OTP.",
      });

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "resend") {
      const { data: profile, error: profileError } = await supabaseClient
        .from("profiles")
        .select("id, full_name")
        .ilike("email", email)
        .maybeSingle();

      if (profileError || !profile) throw new Error("Usuário não encontrado.");

      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

      const encoder = new TextEncoder();
      const otpData = encoder.encode(otp);
      const hashBuffer = await crypto.subtle.digest("SHA-256", otpData);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const codeHash = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

      await supabaseClient.from("email_verification_codes").insert({
        user_id: profile.id,
        email,
        code_hash: codeHash,
        expires_at: expiresAt,
      });

      const emailResult = await sendEmail(supabaseClient, email, profile.full_name, otp, profile.id);

      return new Response(JSON.stringify({
        success: emailResult.success,
        emailSent: emailResult.success,
        warning: emailResult.success ? undefined : RESEND_EMAIL_FALLBACK_MESSAGE,
        error: emailResult.success ? undefined : RESEND_EMAIL_FALLBACK_MESSAGE,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "forgot-password") {
      const { data: profile, error: profileError } = await supabaseClient
        .from("profiles")
        .select("id, full_name")
        .ilike("email", email)
        .maybeSingle();

      if (profileError || !profile) throw new Error("Usuário não encontrado.");

      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

      const encoder = new TextEncoder();
      const otpData = encoder.encode(otp);
      const hashBuffer = await crypto.subtle.digest("SHA-256", otpData);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const codeHash = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

      await supabaseClient.from("email_verification_codes").insert({
        user_id: profile.id,
        email,
        code_hash: codeHash,
        expires_at: expiresAt,
      });

      const emailResult = await invokeSendEmail(supabaseClient, buildEmailPayload({
        to: email,
        type: "recuperacao_senha",
        name: profile.full_name,
        code: otp,
        related_user_id: profile.id,
      }), "Não foi possível enviar o e-mail de recuperação. Tente novamente em instantes.");

      return new Response(JSON.stringify({
        success: emailResult.success,
        emailSent: emailResult.success,
        warning: emailResult.success ? undefined : "Não foi possível enviar o e-mail de recuperação agora. Aguarde alguns minutos e tente novamente.",
        error: emailResult.success ? undefined : "Não foi possível enviar o e-mail de recuperação agora. Aguarde alguns minutos e tente novamente.",
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "reset-password") {
      const { email, code, newPassword } = body;

      const encoder = new TextEncoder();
      const otpData = encoder.encode(code);
      const hashBuffer = await crypto.subtle.digest("SHA-256", otpData);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const codeHash = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

      const { data: codeData, error: codeError } = await supabaseClient
        .from("email_verification_codes")
        .select("*")
        .eq("email", email)
        .eq("code_hash", codeHash)
        .eq("used", false)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (codeError || !codeData) {
        throw new Error("Código inválido ou expirado.");
      }

      const { error: authError } = await supabaseClient.auth.admin.updateUserById(codeData.user_id, {
        password: newPassword,
      });

      if (authError) throw authError;

      await supabaseClient
        .from("email_verification_codes")
        .update({ used: true, used_at: new Date().toISOString() })
        .eq("id", codeData.id);

      await supabaseClient.from("user_audit_logs").insert({
        user_id: codeData.user_id,
        action: "password_reset",
        description: "Senha alterada via código de recuperação.",
      });

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Default response for unhandled actions
    return new Response(JSON.stringify({ success: false, error: "Ação inválida." }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (error: any) {
    console.error("Function error:", error);
    return new Response(JSON.stringify({ success: false, error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

async function sendEmail(
  supabaseClient: any,
  recipientEmail: string,
  fullName: string,
  otp: string,
  relatedUserId?: string | null,
) {
  assertValidOtp(otp);
  return await invokeSendEmail(supabaseClient, buildEmailPayload({
    to: recipientEmail,
    type: "confirmacao_cadastro",
    name: fullName || "usuário",
    code: otp,
    related_user_id: relatedUserId || undefined,
  }), "Erro ao enviar e-mail de confirmação.");
}

async function invokeSendEmail(supabaseClient: any, body: Record<string, unknown>, errorMessage: string) {
  try {
    const config = await getEmailProviderConfig(supabaseClient);
    const templateProps = { ...body, siteName: config.from_name };
    const html = await renderAsync(React.createElement(TransactionalEmail, templateProps));
    const text = await renderAsync(React.createElement(TransactionalEmail, templateProps), { plainText: true });

    let data: any;
    if (config.provider === "lovable") {
      const { sendEmail: directSend } = await import("../_shared/smtp-helper.ts");
      data = await directSend({ ...body, html, text, supabaseClient });
    } else if (config.provider === "smtp") {
      data = await sendViaSmtp({ ...body, html, text }, config);
    } else {
      data = await sendViaApi({ ...body, html, text }, config);
    }

    if (data?.success === false) {
      const message = typeof data.error === "string" && data.error.trim() ? data.error : errorMessage;
      console.error("auth email delivery returned failure:", data);
      await logEmailDeliveryFailure(supabaseClient, body, message, data);
      return { success: false, error: message };
    }
    return { success: true };
  } catch (error) {
    console.error("auth email delivery error:", error);
    await logEmailDeliveryFailure(supabaseClient, body, errorMessage, error);
    return { success: false, error: errorMessage };
  }
}

async function logEmailDeliveryFailure(
  supabaseClient: any,
  body: Record<string, unknown>,
  message: string,
  details: unknown,
) {
  const safeDetails = normalizeErrorDetails(details);
  const recipientEmail = typeof body.to === "string" ? body.to : null;
  const subject = typeof body.subject === "string" ? body.subject : null;
  const context = typeof body.context === "string" ? body.context : typeof body.type === "string" ? body.type : "auth_email";
  const relatedUserId = typeof body.related_user_id === "string" ? body.related_user_id : null;

  const { error: systemLogError } = await supabaseClient.from("system_logs").insert({
    module: "auth",
    event_type: "email_delivery_failed",
    severity: "error",
    status: "failed",
    description: message,
    user_id: relatedUserId,
    user_email: recipientEmail,
    context: {
      email_type: body.type ?? null,
      subject,
      recipient_email: recipientEmail,
      details: safeDetails,
    },
  });
  if (systemLogError) console.error("system log insert failed:", systemLogError);

  if (recipientEmail) {
    const { error: emailLogError } = await supabaseClient.from("email_send_logs").insert({
      recipient_email: recipientEmail,
      email_to: recipientEmail,
      subject,
      template_name: context,
      context,
      status: "failed",
      error_message: message,
      provider: "lovable_emails",
      related_user_id: relatedUserId,
      metadata: { source: "auth-v2", details: safeDetails },
    });
    if (emailLogError) console.error("email log insert failed:", emailLogError);
  }
}

function normalizeErrorDetails(details: unknown) {
  if (details instanceof Error) {
    return { name: details.name, message: details.message, stack: details.stack };
  }
  try {
    return JSON.parse(JSON.stringify(details));
  } catch (_error) {
    return { message: String(details) };
  }
}

export function assertValidOtp(otp: unknown): asserts otp is string {
  if (typeof otp !== "string" || !/^\d{4,8}$/.test(otp.trim())) {
    throw new Error("Código de confirmação inválido — não pode ser enviado vazio.");
  }
}

export function buildEmailPayload(params: {
  to: string;
  type: "confirmacao_cadastro" | "recuperacao_senha";
  name?: string | null;
  code: string;
  related_user_id?: string;
}) {
  assertValidOtp(params.code);
  const subjects: Record<string, string> = {
    confirmacao_cadastro: "Código de confirmação - FACOM Service Desk",
    recuperacao_senha: "Recuperação de senha - FACOM Service Desk",
  };
  const subject = subjects[params.type];
  if (!subject) throw new Error("Tipo de e-mail desconhecido.");
  return {
    to: params.to,
    subject,
    type: params.type,
    name: params.name || "usuário",
    code: params.code.trim(),
    context: params.type,
    ...(params.related_user_id ? { related_user_id: params.related_user_id } : {}),
  };
}
