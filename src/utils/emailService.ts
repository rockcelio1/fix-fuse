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
      
      const rpcData = data as any;
      
      return { 
        success: rpcData?.success || false, 
        data: rpcData, 
        status: rpcData?.status || 'unknown',
        message: rpcData?.message || (rpcData?.success ? 'E-mail enviado com sucesso.' : 'Falha no envio.')
      };
    } catch (error: any) {
      console.error(`[emailService] Failed to send email:`, error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Helper for test emails
   */
  async sendTestEmail(to: string) {
    return this.sendEmail({ 
      to, 
      subject: "Teste de envio - FACOM Service Desk", 
      message: "Este é um e-mail de teste do sistema FACOM Service Desk.",
      html: `
        <div style="font-family: sans-serif; padding: 20px; color: #333;">
          <h2 style="color: #000;">Olá.</h2>
          <p>Este é um e-mail de teste do sistema <strong>FACOM Service Desk</strong>.</p>
          <p>Se você recebeu esta mensagem, o envio de e-mails está funcionando corretamente.</p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
          <p style="font-size: 12px; color: #777;">FACOM F de Almeida Construções LTDA</p>
        </div>
      `,
      type: 'test' 
    });
  }
};
