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
        const msg = (error as any)?.message || (error as any)?.error || "Falha ao invocar serviço de e-mail.";
        throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
      }

      // Edge Function devolve { skipped: true } quando a idempotência bate.
      if (data && typeof data === "object" && (data as any).skipped) {
        const reason = (data as any).reason || "duplicate";
        throw new Error(`Envio ignorado pelo servidor (${reason}). Gere uma nova solicitação.`);
      }

      // Resend devolve { id } em sucesso. Sem id e com error => falha real.
      if (data && typeof data === "object" && !(data as any).id && (data as any).error) {
        const e = (data as any).error;
        throw new Error(typeof e === "string" ? e : JSON.stringify(e));
      }

      return data;
    } catch (err: any) {
      console.error("[appEmailService] Falha crítica no envio:", err);
      throw err instanceof Error ? err : new Error(String(err?.message ?? err));
    }
  }
};
