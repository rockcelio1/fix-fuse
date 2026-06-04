import { supabase } from "@/integrations/supabase/client";

export interface SendEmailOptions {
  to: string;
  subject: string;
  templateName: string;
  payload: Record<string, any>;
  fromName?: string;
  fromEmail?: string;
}

/**
 * appEmailService
 * 
 * Serviço centralizado para envio de e-mails transacionais do aplicativo via Resend.
 * Não envia e-mails de autenticação (mantido no Lovable Emails).
 */
export const appEmailService = {
  /**
   * Envia um e-mail transacional via Edge Function do Supabase (que usa Resend).
   */
  async send(options: SendEmailOptions) {
    const { 
      to, 
      subject, 
      templateName, 
      payload, 
      fromName = "FACOM Service Desk",
      fromEmail = "noreply@resend.chamado.facom.com.br"
    } = options;

    try {
      // Registrar tentativa inicial no log (opcional, mas bom para auditoria)
      // O log final é feito pela Edge Function ou após o retorno
      
      const { data, error } = await supabase.functions.invoke("send-app-email", {
        body: {
          to,
          subject,
          templateName,
          payload,
          fromName,
          fromEmail,
          provider: "resend"
        }
      });

      if (error) {
        console.error("[appEmailService] Erro ao invocar Edge Function:", error);
        throw error;
      }

      return data;
    } catch (err) {
      console.error("[appEmailService] Falha crítica no envio:", err);
      throw err;
    }
  }
};
