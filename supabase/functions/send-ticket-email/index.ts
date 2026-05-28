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

    const { ticketId, type, recipientEmail, ticketNumber, useSmtp } = await req.json();

    if (!recipientEmail) {
      throw new Error("E-mail do destinatário não fornecido.");
    }

    // Get SMTP settings
    const { data: smtpSettings, error: smtpError } = await supabaseClient
      .from("smtp_settings")
      .select("*")
      .eq("is_active", true)
      .maybeSingle();

    // Prepare email content
    let subject = "";
    let content = "";
    const appUrl = "https://central.facom.com.br"; // Base URL

    if (type === "resolved") {
      subject = `Chamado Resolvido: ${ticketNumber}`;
      content = `
        <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff; color: #1e293b;">
          <div style="text-align: center; margin-bottom: 30px;">
             <h1 style="color: #2563eb; margin-bottom: 8px; font-size: 24px; font-weight: 800; letter-spacing: -0.025em;">FACOM CENTRAL</h1>
             <div style="height: 4px; width: 60px; background: #2563eb; margin: 0 auto; border-radius: 2px;"></div>
          </div>
          
          <h2 style="color: #0f172a; font-size: 20px; font-weight: 700; margin-bottom: 16px;">Seu chamado foi resolvido!</h2>
          <p style="font-size: 16px; line-height: 1.6; margin-bottom: 24px;">Olá,</p>
          <p style="font-size: 16px; line-height: 1.6; margin-bottom: 24px;">Informamos que o chamado <strong>${ticketNumber}</strong> foi marcado como resolvido pela nossa equipe técnica.</p>
          
          <div style="background-color: #fef2f2; padding: 20px; border-radius: 12px; border-left: 6px solid #ef4444; margin-bottom: 30px;">
            <p style="margin: 0; color: #991b1b; font-weight: 700; font-size: 15px;">
              Atenção: É obrigatório avaliar este atendimento para que você possa abrir novos chamados no futuro.
            </p>
          </div>
          
          <p style="font-size: 16px; line-height: 1.6; margin-bottom: 32px;">Por favor, clique no botão abaixo para avaliar e concluir o processo:</p>
          
          <div style="text-align: center; margin-bottom: 32px;">
            <a href="${appUrl}/tickets/${ticketId}" 
               style="display: inline-block; background-color: #2563eb; color: #ffffff; padding: 16px 32px; text-decoration: none; border-radius: 12px; font-weight: 700; font-size: 16px; box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.2);">
               AVALIAR ATENDIMENTO
            </a>
          </div>
          
          <p style="font-size: 14px; color: #64748b; text-align: center; margin-top: 40px; border-top: 1px solid #f1f5f9; padding-top: 24px;">
            Este é um e-mail automático da Central de Serviços FACOM. Não é necessário responder.<br>
            &copy; 2026 FACOM - Tecnologia e Inovação.
          </p>
        </div>
      `;
    } else if (type === "test") {
      subject = "Teste de Configuração de E-mail - FACOM";
      content = `
        <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff; color: #1e293b;">
          <div style="text-align: center; margin-bottom: 30px;">
             <h1 style="color: #10b981; margin-bottom: 8px; font-size: 24px; font-weight: 800; letter-spacing: -0.025em;">FACOM CENTRAL</h1>
             <div style="height: 4px; width: 60px; background: #10b981; margin: 0 auto; border-radius: 2px;"></div>
          </div>
          
          <h2 style="color: #0f172a; font-size: 20px; font-weight: 700; margin-bottom: 16px; text-align: center;">Conexão Bem-sucedida!</h2>
          <p style="font-size: 16px; line-height: 1.6; margin-bottom: 24px;">Olá,</p>
          <p style="font-size: 16px; line-height: 1.6; margin-bottom: 24px;">Este é um e-mail de teste enviado para confirmar que as configurações de SMTP do sistema estão funcionando corretamente.</p>
          
          <div style="text-align: center; margin-bottom: 20px;">
            <a href="${appUrl}/admin/email-settings" 
               style="display: inline-block; background-color: #2563eb; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 12px; font-weight: 700; font-size: 15px;">
               CONFIGURAÇÕES DE E-MAIL
            </a>
          </div>
          
          <div style="text-align: center;">
            <a href="${appUrl}" 
               style="display: inline-block; background-color: #f1f5f9; color: #475569; padding: 14px 28px; text-decoration: none; border-radius: 12px; font-weight: 700; font-size: 15px;">
               IR PARA O DASHBOARD
            </a>
          </div>
          
          <p style="font-size: 14px; color: #64748b; text-align: center; margin-top: 40px; border-top: 1px solid #f1f5f9; padding-top: 24px;">
            Central de Serviços FACOM<br>
            &copy; 2026 FACOM - Tecnologia e Inovação.
          </p>
        </div>
      `;
    } else {
       subject = `Atualização de Chamado: ${ticketNumber}`;
       content = `
         <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
           <h2>Nova Atualização</h2>
           <p>O seu chamado ${ticketNumber} teve uma nova atualização.</p>
           <p>Por favor, verifique os detalhes no sistema.</p>
           <div style="text-align: center; margin-top: 30px;">
             <a href="${appUrl}/tickets/${ticketId}" 
                style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; font-weight: bold;">
                Ver Chamado
             </a>
           </div>
         </div>
       `;
    }

    if (smtpSettings) {
      const port = Number(smtpSettings.port) || 587;
      const encryption = smtpSettings.encryption?.toLowerCase();
      
      // Determine if we should use implicit TLS (SSL) or STARTTLS
      // SSL (port 465) usually uses implicit TLS.
      // TLS (port 587) uses STARTTLS.
      const useImplicitTls = encryption === 'ssl' || port === 465;
      
      console.log(`Connecting to ${smtpSettings.host}:${port} with encryption: ${encryption} (Implicit TLS: ${useImplicitTls})`);

      const client = new SMTPClient({
        connection: {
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
          content: content,
          html: content,
        });
      } finally {
        try { await client.close(); } catch (_) { /* ignore */ }
      }

      return new Response(JSON.stringify({ success: true, method: "smtp" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fallback to Microsoft Graph if no SMTP configured
    const { data: graphSettings } = await supabaseClient
      .from("microsoft_365_settings")
      .select("*")
      .maybeSingle();

    if (graphSettings) {
      const { tenant_id, client_id, client_secret } = graphSettings;
      const tokenResponse = await fetch(
        `https://login.microsoftonline.com/${tenant_id}/oauth2/v2.0/token`,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            client_id,
            client_secret,
            scope: "https://graph.microsoft.com/.default",
            grant_type: "client_credentials",
          }),
        }
      );
      const tokenData = await tokenResponse.json();
      if (!tokenResponse.ok) throw new Error(tokenData.error_description || tokenData.error);
      const accessToken = tokenData.access_token;

      const sendResponse = await fetch(`https://graph.microsoft.com/v1.0/users/processos@facom.com.br/sendMail`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: {
            subject,
            body: { contentType: "HTML", content },
            toRecipients: [{ emailAddress: { address: recipientEmail } }],
          },
          saveToSentItems: "false",
        }),
      });

      if (!sendResponse.ok) {
        const errorData = await sendResponse.json();
        throw new Error(`Falha ao enviar e-mail via Graph API: ${errorData?.error?.message}`);
      }

      return new Response(JSON.stringify({ success: true, method: "graph" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    throw new Error("Configurações SMTP ou Microsoft 365 não encontradas.");
  } catch (error) {
    console.error("Function error:", error);
    return new Response(JSON.stringify({ success: false, error: error.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
