
// Overwriting smtp-helper.ts to use Lovable Emails native queue system
// This maintains backward compatibility with existing functions while switching to native sending.

export async function sendEmail({ to, subject, content, html, context, sentBy, supabaseClient }: {
  to: string;
  subject: string;
  content: string;
  html?: string;
  context: string;
  sentBy?: string;
  supabaseClient: any;
}) {
  console.log(`Enfileirando e-mail para ${to} via Lovable Emails...`);

  try {
    // Insert into the transactional_emails queue
    // The process-email-queue edge function will handle the actual sending
    const { error: queueError } = await supabaseClient.rpc('enqueue_email', {
      queue_name: 'transactional_emails',
      message: {
        to,
        subject,
        text: content,
        html: html || content,
        purpose: 'transactional',
        label: context,
        queued_at: new Date().toISOString()
      }
    });

    if (queueError) throw queueError;

    // Log the intent to send
    await supabaseClient.from("email_send_logs").insert({
      email_to: to,
      subject,
      status: "queued",
      provider: "lovable_emails",
      sent_by: sentBy,
      context,
    });

    return { success: true };
  } catch (error: any) {
    console.error("Erro ao enfileirar e-mail:", error);
    
    // Log error
    await supabaseClient.from("email_send_logs").insert({
      email_to: to,
      subject,
      status: "error",
      provider: "lovable_emails",
      error_message: error.message,
      sent_by: sentBy,
      context,
    });

    throw error;
  }
}
