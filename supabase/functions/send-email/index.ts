import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import * as React from 'npm:react@18.3.1';
import { renderAsync } from 'npm:@react-email/components@0.0.22';
import { sendEmail } from "../_shared/smtp-helper.ts";
import { TransactionalEmail } from "../_shared/email-templates/transactional.tsx";


const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders, status: 200 });
  }

  try {
    const { to, type, subject: customSubject, message: customMessage, related_user_id, related_ticket_id, ticket_number, ticket_title, priority, tech_name, category, requester_name, last_message, solution } = await req.json();

    if (!to) {
      return new Response(
        JSON.stringify({ success: false, error: "Destinatário (to) não informado" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseKey);

    let subject = customSubject || "Notificação - FACOM Service Desk";
    let content = customMessage || "Mensagem do sistema.";

    let logTemplateName = type || 'transactional';
    if (type === 'teste_envio' || type === 'test') {
      subject = "Teste de envio - FACOM Service Desk";
      content = "Este é um e-mail de teste do sistema FACOM Service Desk. Se você recebeu esta mensagem, as configurações do Lovable Emails estão corretas.";
      logTemplateName = 'teste_envio';
    } else if (type === 'novo_chamado_aberto' || type === 'opened') {
      subject = `Novo chamado aberto - ${ticket_number}`;
      logTemplateName = 'novo_chamado_aberto';
    } else if (type === 'chamado_atribuido' || type === 'assigned') {
      subject = `Chamado atribuído - ${ticket_number}`;
      logTemplateName = 'chamado_atribuido';
    } else if (type === 'nova_resposta_chamado' || type === 'updated') {
      subject = `Nova resposta no chamado - ${ticket_number}`;
      logTemplateName = 'nova_resposta_chamado';
    } else if (type === 'chamado_resolvido' || type === 'resolved') {
      subject = `Chamado resolvido - ${ticket_number}`;
      logTemplateName = 'chamado_resolvido';
    }

    const templateProps = {
      siteName: "FACOM Service Desk",
      name: to.split('@')[0],
      ticket_number,
      ticket_title,
      category,
      priority,
      technician_name: tech_name,
      requester_name,
      last_message,
      solution,
      type: logTemplateName
    };

    const html = await renderAsync(React.createElement(TransactionalEmail, templateProps));
    const text = await renderAsync(React.createElement(TransactionalEmail, templateProps), { plainText: true });

    const result = await sendEmail({
      to,
      subject,
      content,
      html,
      text,
      context: logTemplateName,
      related_user_id,
      related_ticket_id,
      supabaseClient: supabase,
      template_name: logTemplateName,
      template_props: templateProps
    });

    return new Response(
      JSON.stringify({ success: true, message: "E-mail enfileirado com sucesso pelo Lovable Emails.", messageId: result.message_id }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );

  } catch (error: any) {
    console.error("Erro no processamento:", error.message);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500 }
    );
  }
});
