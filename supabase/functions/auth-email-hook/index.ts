import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SmtpClient } from "https://deno.land/x/smtp@v0.7.0/mod.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const payload = await req.json();
    console.log("Auth Hook Payload:", payload);

    const { user, otp, action_link, event } = payload;
    const recipientEmail = user.email;

    const { data: smtpSettings } = await supabaseClient
      .from("smtp_settings")
      .select("*")
      .eq("is_active", true)
      .maybeSingle();

    if (!smtpSettings) {
      return new Response(JSON.stringify({ error: "SMTP not configured" }), { status: 200 });
    }

    let subject = "Notificação do Sistema";
    let htmlContent = "";

    if (event === "recovery") {
      subject = "Recuperação de Senha - FACOM";
      htmlContent = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 30px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #2563eb;">Recuperação de Senha</h2>
          <p>Você solicitou a alteração de sua senha na Central FACOM.</p>
          <p>Clique no botão abaixo para definir sua nova senha:</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${action_link}" style="background-color: #2563eb; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">ALTERAR MINHA SENHA</a>
          </div>
          <p style="font-size: 12px; color: #64748b;">Se você não solicitou esta alteração, ignore este e-mail.</p>
        </div>
      `;
    } else if (event === "signup" || event === "invite") {
      subject = "Bem-vindo à Central FACOM";
      htmlContent = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 30px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #2563eb;">Confirme seu cadastro</h2>
          <p>Olá! Sua conta foi criada na Central de Serviços FACOM.</p>
          <p>Para começar a usar o sistema, confirme seu e-mail clicando abaixo:</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${action_link}" style="background-color: #2563eb; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">CONFIRMAR E-MAIL</a>
          </div>
        </div>
      `;
    }

    if (htmlContent) {
      const port = Number(smtpSettings.port) || 587;
      const encryption = smtpSettings.encryption?.toLowerCase();
      const useImplicitTls = encryption === 'ssl' || port === 465;

      console.log(`Auth Hook: Connecting to ${smtpSettings.host}:${port} with encryption: ${encryption} (Implicit TLS: ${useImplicitTls})`);

      const client = new SMTPClient({
      const client = new SmtpClient();

      try {
        if (encryption === 'ssl' || port === 465) {
          await client.connectTLS({
            hostname: smtpSettings.host,
            port: port,
            username: smtpSettings.user,
            password: smtpSettings.password,
          });
        } else {
          await client.connect({
            hostname: smtpSettings.host,
            port: port,
            username: smtpSettings.user,
            password: smtpSettings.password,
          });
        }

        await client.send({
          from: smtpSettings.sender_email || smtpSettings.user,
          to: recipientEmail,
          subject,
          content: "Notificação do Sistema",
          html: htmlContent,
        });
      } finally {
        try { await client.close(); } catch (_) { /* ignore */ }
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }

    return new Response(JSON.stringify({ success: false, message: "Unhandled event" }), { status: 200 });
  } catch (error) {
    console.error("Auth Hook Error:", error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
});
