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

      if (error) throw error;
      return { success: true, data };
    } catch (error: any) {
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
