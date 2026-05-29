import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import * as React from 'npm:react@18.3.1';
import { renderAsync } from 'npm:@react-email/components@0.0.22';
import { notifyUser } from "../_shared/notification-helper.ts";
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
    const { to, type, subject: customSubject, message: customMessage, related_user_id, related_ticket_id, ticket_number, ticket_title, priority, tech_name, category, requester_name, last_message, solution, manual_trigger, button_confirmed } = await req.json();

    if (!to) {
      return new Response(
        JSON.stringify({ success: false, error: "Destinatário (to) não informado" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseKey);

    // 1. Block automatic test emails
    if ((type === 'teste_envio' || type === 'test') && (!manual_trigger || !button_confirmed)) {
      console.warn(`[send-email] Automatic test email blocked for ${to}.`);
      
      const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
      const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
      const supabase = createClient(supabaseUrl, supabaseKey);

      await supabase.from('email_send_logs').insert({
        recipient_email: to,
        email_to: to,
        subject: customSubject || "Teste de envio - Bloqueado",
        template_name: 'teste_envio',
        status: 'blocked',
        context: 'blocked_automatic_test_email',
        provider: 'lovable_emails',
        error_message: "Envio automático de e-mail de teste bloqueado. O envio só é permitido por ação manual do administrador.",
        related_user_id
      });

      return new Response(
        JSON.stringify({ success: false, error: "Envio de e-mail de teste bloqueado. Use o botão Enviar e-mail de teste." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 403 }
      );
    }

    let subject = customSubject || "Notificação - FACOM Service Desk";
    let content = customMessage || "Mensagem do sistema.";

    let logTemplateName = type || 'transactional';
    let notificationType = 'ticket_updated'; 
    let notificationTitle = "Atualização no Chamado";
    let notificationContent = `O chamado ${ticket_number || ''} foi atualizado.`;

    if (type === 'teste_envio' || type === 'test') {
      subject = "Teste de envio - FACOM Service Desk";
      content = "Este é um e-mail de teste do sistema FACOM Service Desk. Se você recebeu esta mensagem, as configurações do Lovable Emails estão corretas.";
      logTemplateName = 'teste_envio';
      notificationType = 'test';
      notificationTitle = "E-mail de Teste";
      notificationContent = "Este é um teste do sistema de notificações.";
    } else if (type === 'confirmacao_cadastro' || type === 'verification') {
      subject = "Código de confirmação - FACOM Service Desk";
      logTemplateName = 'confirmacao_cadastro';
      notificationType = 'verification';
      notificationTitle = "Confirmação de E-mail";
      notificationContent = "Um código de confirmação foi enviado para o seu e-mail.";
    } else if (type === 'boas_vindas') {
      subject = "Bem-vindo ao FACOM Service Desk";
      logTemplateName = 'boas_vindas';
      notificationType = 'welcome';
      notificationTitle = "Bem-vindo";
      notificationContent = "Sua conta foi ativada com sucesso!";
    } else if (type === 'recuperacao_senha' || type === 'password_recovery') {
      subject = "Recuperação de senha - FACOM Service Desk";
      logTemplateName = 'recuperacao_senha';
      notificationType = 'password_recovery';
      notificationTitle = "Recuperação de Senha";
      notificationContent = "Um código de recuperação de senha foi solicitado.";
    } else if (type === 'novo_chamado_aberto' || type === 'opened') {
      subject = `Novo chamado aberto - ${ticket_number}`;
      logTemplateName = 'novo_chamado_aberto';
      notificationType = 'ticket_created';
      notificationTitle = "Novo Chamado Aberto";
      notificationContent = `Seu chamado ${ticket_number} foi aberto com sucesso: ${ticket_title}`;
    } else if (type === 'chamado_atribuido' || type === 'assigned') {
      subject = `Chamado atribuído - ${ticket_number}`;
      logTemplateName = 'chamado_atribuido';
      notificationType = 'ticket_assigned';
      notificationTitle = "Chamado Atribuído";
      notificationContent = `O chamado ${ticket_number} foi atribuído para você: ${ticket_title}`;
    } else if (type === 'nova_resposta_chamado' || type === 'updated' || type === 'update') {
      subject = `Nova resposta no chamado - ${ticket_number}`;
      logTemplateName = 'nova_resposta_chamado';
      notificationType = 'ticket_updated';
      notificationTitle = "Nova Resposta";
      notificationContent = `Nova atualização no chamado ${ticket_number}: ${ticket_title}`;
    } else if (type === 'chamado_resolvido' || type === 'resolved') {
      subject = `Chamado resolvido - ${ticket_number}`;
      logTemplateName = 'chamado_resolvido';
      notificationType = 'ticket_resolved';
      notificationTitle = "Chamado Resolvido";
      notificationContent = `O chamado ${ticket_number} foi marcado como resolvido.`;
    }

    const templateProps = {
      siteName: "FACOM Service Desk",
      name: requester_name || to.split('@')[0],
      ticket_number,
      ticket_title,
      category,
      priority,
      technician_name: tech_name,
      requester_name,
      last_message,
      solution,
      type: logTemplateName,
      code: customMessage,
      manual_trigger,
      button_confirmed
    };

    const html = await renderAsync(React.createElement(TransactionalEmail, templateProps));
    const text = await renderAsync(React.createElement(TransactionalEmail, templateProps), { plainText: true });

    // Determinar user_id para a notificação
    let targetUserId = related_user_id;
    if (!targetUserId) {
      const { data: userData } = await supabase.from('profiles').select('id').eq('email', to).maybeSingle();
      targetUserId = userData?.id;
    }

    if (targetUserId) {
      await notifyUser({
        user_id: targetUserId,
        type: notificationType,
        title: notificationTitle,
        content: notificationContent,
        related_id: related_ticket_id,
        email_options: {
          to,
          subject,
          content,
          html,
          text,
          context: manual_trigger ? 'manual_admin_test' : logTemplateName,
          template_name: logTemplateName,
          template_props: templateProps,
          manual_trigger,
          button_confirmed
        },
        supabaseClient: supabase
      });
    } else {
      // Fallback para envio direto se não houver usuário (ex: convite)
      console.warn("User not found for notification, sending email directly.");
      const { sendEmail: directSend } = await import("../_shared/smtp-helper.ts");
      const result = await directSend({
        to,
        subject,
        content,
        html,
        text,
        context: manual_trigger ? 'manual_admin_test' : logTemplateName,
        template_name: logTemplateName,
        template_props: templateProps,
        manual_trigger,
        button_confirmed,
        supabaseClient: supabase
      });
      
      return new Response(
        JSON.stringify(result),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: result.success ? 200 : 500 }
      );
    }

    return new Response(
      JSON.stringify({ success: true, message: "Notificação processada com sucesso." }),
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
