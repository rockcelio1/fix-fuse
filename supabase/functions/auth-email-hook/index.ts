import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendEmail } from "../_shared/smtp-helper.ts";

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
    const recipientEmail = user?.email;

    if (!recipientEmail) {
      console.error("No recipient email found in payload");
      return new Response(JSON.stringify({ error: "No recipient email" }), { status: 400 });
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
    } else if (event === "signup" || event === "invite" || event === "email_change_confirm") {
      subject = "Bem-vindo à Central FACOM";
      htmlContent = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 30px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #2563eb;">Confirme seu cadastro</h2>
          <p>Olá! Sua conta foi criada ou atualizada na Central de Serviços FACOM.</p>
          <p>Para continuar, confirme seu e-mail clicando abaixo:</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${action_link}" style="background-color: #2563eb; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">CONFIRMAR E-MAIL</a>
          </div>
        </div>
      `;
    }

    if (htmlContent) {
      await sendEmail({
        to: recipientEmail,
        subject,
        content: "Notificação do Sistema",
        html: htmlContent,
        context: `auth_${event}`,
        supabaseClient,
      });

      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }

    return new Response(JSON.stringify({ success: false, message: "Unhandled event" }), { status: 200 });
  } catch (error: any) {
    console.error("Auth Hook Error:", error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
});