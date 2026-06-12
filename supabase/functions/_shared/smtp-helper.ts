import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export interface SendEmailOptions {
  to: string;
  subject: string;
  content: string;
  html?: string;
  text?: string;
  context?: string;
  template_name?: string;
  template_props?: Record<string, any>;
  related_user_id?: string;
  related_ticket_id?: string;
  recipient_name?: string;
  manual_trigger?: boolean;
  button_confirmed?: boolean;
  supabaseClient: ReturnType<typeof createClient>;
}

/**
 * Service to handle email sending with rate limit control and queueing.
 */
export async function sendEmail({
  to,
  subject,
  content,
  html,
  text,
  context = "general",
  template_name,
  template_props,
  related_user_id,
  related_ticket_id,
  recipient_name,
  manual_trigger,
  button_confirmed,
  supabaseClient
}: SendEmailOptions) {
  const senderDomain = "notify.chamado.facom.com.br";
  const fromEmail = `noreply@${senderDomain}`;
  const siteName = "Sistema de chamados FACOM";
  const from = `${siteName} <${fromEmail}>`;
  const finalTemplateName = template_name || context;

  console.log(`[smtp-helper] Processing email for ${to}, subject: ${subject}`);

  // 1. Basic Validations
  if (!to || !to.includes('@')) {
    const error = "Destinatário inválido ou não informado.";
    await logEmail(supabaseClient, { to, fromEmail, subject, template_name: finalTemplateName, status: 'failed', error, related_user_id, related_ticket_id });
    return { success: false, error };
  }

  // 2. Anti-spam / Duplicate prevention (60 seconds)
  if (['verification', 'confirmacao_cadastro', 'recuperacao_senha', 'password_recovery'].includes(finalTemplateName)) {
    const { data: recent } = await supabaseClient
      .from('email_send_logs')
      .select('created_at')
      .eq('recipient_email', to)
      .eq('template_name', finalTemplateName)
      .gt('created_at', new Date(Date.now() - 60000).toISOString())
      .limit(1)
      .maybeSingle();

    if (recent) {
      const error = "Muitas solicitações em curto espaço de tempo. Aguarde 60 segundos.";
      return { success: false, error };
    }
  }

  // 3. Check Internal Rate Limit
  const { data: state } = await supabaseClient
    .from('email_send_state')
    .select('retry_after_until')
    .single();

  const isCurrentlyRateLimited = state?.retry_after_until && new Date(state.retry_after_until) > new Date();

  // 4. Decision: Send immediately or Queue
  if (isCurrentlyRateLimited) {
    console.log(`[smtp-helper] System is rate limited. Enqueueing email for ${to}`);
    await enqueueEmail(supabaseClient, {
      to, recipient_name, from_email: fromEmail, subject, template_name: finalTemplateName,
      payload: { html, text, content, template_props },
      status: 'rate_limited',
      related_user_id, related_ticket_id
    });
    
    await logEmail(supabaseClient, { 
      to, fromEmail, subject, template_name: finalTemplateName, 
      status: 'rate_limited', 
      error: 'Limite de envio atingido. O e-mail foi colocado na fila e será enviado automaticamente.',
      related_user_id, related_ticket_id,
      manual_trigger, button_confirmed
    });

    return { success: true, queued: true, message: "Limite de envio atingido. O e-mail será enviado automaticamente assim que possível." };
  }

  // 5. Attempt Real-time Enqueue (PGMQ handles the actual sending via process-email-queue)
  // We use the existing PGMQ infrastructure as the primary delivery mechanism,
  // but we add our own management table (email_queue) for visibility and fallback.
  
  const logId = crypto.randomUUID();
  const { error: pgmqError } = await supabaseClient.rpc('enqueue_email', {
    queue_name: 'transactional_emails',
    payload: {
      message_id: logId,
      idempotency_key: logId,
      to,
      from,
      sender_domain: senderDomain,
      subject,
      html: html || `<div>${content}</div>`,
      text: text || content,
      purpose: 'transactional',
      label: finalTemplateName,
      queued_at: new Date().toISOString(),
      template_props,
      manual_trigger,
      button_confirmed
    },
  });

  if (pgmqError) {
    console.error('[smtp-helper] PGMQ Enqueue Error:', pgmqError);
    // Fallback to our internal queue
    await enqueueEmail(supabaseClient, {
      to, recipient_name, from_email: fromEmail, subject, template_name: finalTemplateName,
      payload: { html, text, content, template_props },
      status: 'queued',
      related_user_id, related_ticket_id
    });
    
    await logEmail(supabaseClient, { to, fromEmail, subject, template_name: finalTemplateName, status: 'queued', related_user_id, related_ticket_id, manual_trigger, button_confirmed });
    return { success: true, queued: true, message: "E-mail colocado na fila de envio." };
  }

  // Log as pending (will be updated to 'sent' by the worker)
  await logEmail(supabaseClient, { 
    id: logId, to, fromEmail, subject, template_name: finalTemplateName, 
    status: 'pending', related_user_id, related_ticket_id, manual_trigger, button_confirmed 
  });

  return { success: true, message: "E-mail enviado com sucesso." };
}

async function logEmail(supabase: any, data: any) {
  const { error } = await supabase.from('email_send_logs').insert({
    id: data.id || crypto.randomUUID(),
    recipient_email: data.to,
    email_to: data.to,
    from_email: data.fromEmail,
    subject: data.subject,
    template_name: data.template_name,
    status: data.status,
    error_message: data.error,
    related_user_id: data.related_user_id,
    related_ticket_id: data.related_ticket_id,
    provider: 'lovable_emails',
    context: data.manual_trigger ? 'manual_admin_test' : data.template_name,
    metadata: {
      manual_trigger: data.manual_trigger || false,
      button_confirmed: data.button_confirmed || false
    }
  });
  if (error) console.error('[smtp-helper] Error logging email:', error);
}

async function enqueueEmail(supabase: any, data: any) {
  const { error } = await supabase.from('email_queue').insert({
    recipient_email: data.to,
    recipient_name: data.recipient_name,
    from_email: data.from_email,
    subject: data.subject,
    template_name: data.template_name,
    payload: data.payload,
    status: data.status,
    related_user_id: data.related_user_id,
    related_ticket_id: data.related_ticket_id,
    next_retry_at: data.status === 'rate_limited' 
      ? new Date(Date.now() + 15 * 60 * 1000).toISOString() 
      : new Date().toISOString()
  });
  if (error) console.error('[smtp-helper] Error enqueuing email:', error);
}
