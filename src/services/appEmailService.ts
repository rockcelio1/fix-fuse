import { supabase } from "@/integrations/supabase/client";

export interface SendEmailOptions {
  to: string;
  cc?: string | string[];
  subject: string;
  templateName: string;
  payload: Record<string, any>;
  fromName?: string;
  fromEmail?: string;
  idempotencyKey?: string;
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
   * Suporta CC (deduplicado server-side) e idempotencyKey para evitar duplicatas.
   */
  async send(options: SendEmailOptions) {
    const {
      to,
      cc,
      subject,
      templateName,
      payload,
      fromName = "Sistema de chamados FACOM",
      fromEmail = "noreply@resend.chamado.facom.com.br",
      idempotencyKey,
    } = options;

    try {
      const { data, error } = await supabase.functions.invoke("send-app-email", {
        body: {
          to,
          cc,
          subject,
          templateName,
          payload,
          fromName,
          fromEmail,
          provider: "resend",
          idempotencyKey,
        }
      });

      if (error) {
        console.error("[appEmailService] Erro ao invocar Edge Function:", error);
        return { error };
      }

      return data;
    } catch (err) {
      console.error("[appEmailService] Falha crítica no envio:", err);
      return { error: err };
    }
  }
};
