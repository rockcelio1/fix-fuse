import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export interface SendEmailOptions {
  to: string;
  subject: string;
  content: string;
  html?: string;
  text?: string;
  context?: string;
  related_user_id?: string;
  related_ticket_id?: string;
  template_props?: Record<string, any>;
  template_name?: string;
  supabaseClient: ReturnType<typeof createClient>;
}

export async function sendEmail({
  to,
  subject,
  content,
  html,
  text,
  context = "general",
  related_user_id,
  related_ticket_id,
  template_props,
  template_name,
  supabaseClient
}: SendEmailOptions) {
  const messageId = crypto.randomUUID();
  const siteName = "FACOM Service Desk";
  const senderDomain = "notify.chamado.facom.com.br";
  const fromDomain = "notify.chamado.facom.com.br";

  // Log pending
  await supabaseClient.from('email_send_logs').insert({
    message_id: messageId,
    // email_to: to, (handled below)
    email_to: to,
    subject: subject,
    template_name: template_name || context,
    context: context,
    status: 'pending',
    related_user_id,
    related_ticket_id,
    provider: 'lovable_emails'
  });

  // Enqueue
  const { error: enqueueError } = await supabaseClient.rpc('enqueue_email', {
    queue_name: 'transactional_emails',
    payload: {
      message_id: messageId,
      idempotency_key: messageId,
      to,
      from: `${siteName} <noreply@${fromDomain}>`,
      sender_domain: senderDomain,
      subject,
      html: html || `<div>${content}</div>`,
      text: text || content,
      purpose: 'transactional',
      label: template_name || context,
      queued_at: new Date().toISOString(),
      template_props
    },
  });

  if (enqueueError) {
    console.error('Failed to enqueue email', { error: enqueueError, to, context });
    await supabaseClient.from('email_send_logs').update({
      status: 'failed',
      error_message: 'Failed to enqueue email'
    }).eq('id', messageId); // if messageId was the log ID
    
    return { success: false, error: enqueueError };
  }

  return { success: true, message_id: messageId };
}
