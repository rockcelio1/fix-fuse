import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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

    const { ticketId, type, recipientEmail, ticketNumber } = await req.json();

    if (!recipientEmail) {
      throw new Error("E-mail do destinatário não fornecido.");
    }

    // Get M365 settings
    const { data: settings, error: fetchError } = await supabaseClient
      .from("microsoft_365_settings")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    
    if (fetchError || !settings) {
      throw new Error("Configurações do Microsoft 365 não encontradas.");
    }

    const { tenant_id, client_id, client_secret } = settings;

    // Get OAuth Token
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

    // Prepare email content
    let subject = "";
    let content = "";

    if (type === "resolved") {
      subject = `Chamado Resolvido: ${ticketNumber}`;
      content = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
          <h2 style="color: #2563eb;">Seu chamado foi resolvido!</h2>
          <p>Olá,</p>
          <p>O chamado <strong>${ticketNumber}</strong> foi marcado como resolvido pela nossa equipe técnica.</p>
          <p style="background-color: #fef2f2; padding: 15px; border-radius: 8px; border-left: 4px solid #ef4444; color: #991b1b; font-weight: bold;">
            Atenção: É obrigatório avaliar este atendimento para que você possa abrir novos chamados no futuro.
          </p>
          <p>Por favor, acesse o sistema para realizar a avaliação e encerrar definitivamente o chamado.</p>
          <div style="text-align: center; margin-top: 30px;">
            <a href="https://central.facom.com.br/tickets/${ticketId}" 
               style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; font-weight: bold;">
               Avaliar Atendimento
            </a>
          </div>
          <p style="margin-top: 40px; font-size: 12px; color: #666; border-top: 1px solid #eee; padding-top: 20px;">
            Este é um e-mail automático da Central de Serviços FACOM. Por favor, não responda.
          </p>
        </div>
      `;
    } else {
       subject = `Atualização de Chamado: ${ticketNumber}`;
       content = `<p>O seu chamado ${ticketNumber} teve uma nova atualização. Por favor, verifique no sistema.</p>`;
    }

    // Send email via Graph API
    // We try to send from a generic account or the app account if allowed
    const senderEmail = "processos@facom.com.br";
    
    const sendResponse = await fetch(`https://graph.microsoft.com/v1.0/users/${senderEmail}/sendMail`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          subject,
          body: {
            contentType: "HTML",
            content,
          },
          toRecipients: [
            {
              emailAddress: {
                address: recipientEmail,
              },
            },
          ],
        },
        saveToSentItems: "false",
      }),
    });

    if (!sendResponse.ok) {
      const errorData = await sendResponse.json();
      console.error("Error sending email:", errorData);
      throw new Error(`Falha ao enviar e-mail via Graph API: ${errorData?.error?.message}`);
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Function error:", error);
    return new Response(JSON.stringify({ success: false, error: error.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
