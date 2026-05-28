import { supabase } from "@/integrations/supabase/client";

/**
 * Service to handle system email communications via Lovable Emails.
 * All email sending should go through this service.
 */
export const emailService = {
  /**
   * Sends a generic email by calling the enqueue_email RPC.
   */
  async sendEmail({ to, subject, message, html, type = 'general', relatedUserId, relatedTicketId }: { 
    to: string; 
    subject: string; 
    message?: string;
    html?: string;
    type?: string;
    relatedUserId?: string;
    relatedTicketId?: string;
  }) {
    console.log(`[emailService] Sending ${type} email to ${to}...`);
    
    try {
      const { data, error } = await supabase.rpc("enqueue_email", {
        message: { 
          to, 
          subject, 
          message, 
          html: html || message,
          context: type,
          related_user_id: relatedUserId,
          related_ticket_id: relatedTicketId
        }
      });

  async sendTestEmail(to: string) {
    return this.sendEmail({ 
      to, 
      subject: "Teste de envio - FACOM Service Desk", 
      message: "Este é um e-mail de teste do sistema FACOM Service Desk.",
      html: `
        <div style="font-family: sans-serif; padding: 20px;">
          <p>Olá.</p>
          <p>Este é um e-mail de teste do sistema FACOM Service Desk.</p>
          <p>Se você recebeu esta mensagem, o envio de e-mails pelo Lovable Emails está funcionando corretamente.</p>
          <p style="margin-top: 20px;">FACOM F de Almeida Construções LTDA</p>
        </div>
      `,
      type: 'test' 
    });
  },
      console.error(`[emailService] Failed to send email:`, error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Helper for test emails
   */
  async sendTestEmail(to: string) {
    return this.sendEmail({ to, type: 'test' });
  },

  /**
   * Log email activity manually if needed
   */
  async logEmail({ to, subject, status, error, context }: {
    to: string;
    subject: string;
    status: 'sent' | 'error' | 'queued' | 'pending';
    error?: string;
    context?: string;
  }) {
    const { data: { user } } = await supabase.auth.getUser();
    
    // Map status to valid database constraints
    const dbStatus = status === 'error' ? 'failed' : (status === 'queued' ? 'pending' : status);

    await supabase.from("email_send_log").insert({
      recipient_email: to,
      template_name: context || subject,
      status: dbStatus,
      error_message: error,
      metadata: {
        subject,
        sent_by: user?.id,
        provider: 'lovable_emails'
      }
    });
  }
};
