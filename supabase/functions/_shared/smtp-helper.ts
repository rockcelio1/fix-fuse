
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

    // Note: The public.enqueue_email RPC now handles logging into email_send_log automatically.
    return { success: true };
  } catch (error: any) {
    console.error("Erro ao enfileirar e-mail:", error);
    throw error;
  }
}
