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
 * Serviço centralizado para envio de e-mails do aplicativo pela infraestrutura de e-mail do Lovable Cloud.
 * Não envia e-mails de autenticação.
 */
export const appEmailService = {
  /**
   * Envia um e-mail via Edge Function.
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
      fromEmail = "noreply@notify.chamado.facom.com.br",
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
          provider: "lovable",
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
