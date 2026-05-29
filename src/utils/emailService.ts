import { supabase } from "@/integrations/supabase/client";

/**
 * Service to handle system notifications and email communications via Lovable Emails.
 */
export const emailService = {
  /**
   * Sends a notification (Email + In-app) by calling the send-email Edge Function.
   */
  async sendEmail(options: { 
    to: string; 
    type?: string;
    subject?: string;
    message?: string;
    related_user_id?: string;
    related_ticket_id?: string;
    ticket_number?: string;
    ticket_title?: string;
    priority?: string;
    tech_name?: string;
    category?: string;
    requester_name?: string;
    last_message?: string;
    solution?: string;
    manual_trigger?: boolean;
    button_confirmed?: boolean;
  }) {
    console.log(`[emailService] Triggering ${options.type || 'general'} notification to ${options.to}...`);
    
    try {
      const { data, error } = await supabase.functions.invoke("send-email", {
        body: options
      });
 
      if (error) throw error;
      
      return { 
        success: true, 
        data, 
        message: 'Notificação processada com sucesso.'
      };
    } catch (error: any) {
      console.error(`[emailService] Failed to trigger notification:`, error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Helper for test emails
   */
  async sendTestEmail(to: string, manual_trigger: boolean = false, button_confirmed: boolean = false) {
    if (!manual_trigger || !button_confirmed) {
      console.warn(`[emailService] Automatic test email blocked for ${to}.`);
      return { 
        success: false, 
        error: "Envio de e-mail de teste bloqueado. O envio só é permitido por ação manual do administrador." 
      };
    }

    return this.sendEmail({ 
      to, 
      type: 'teste_envio',
      manual_trigger,
      button_confirmed
    });
  }
};
