import { SmtpClient } from "https://deno.land/x/smtp@v0.7.0/mod.ts";

export async function sendEmail({ to, subject, content, html, context, sentBy, supabaseClient }: {
  to: string;
  subject: string;
  content: string;
  html?: string;
  context: string;
  sentBy?: string;
  supabaseClient: any;
}) {
  const host = Deno.env.get("SMTP_HOST");
  const portStr = Deno.env.get("SMTP_PORT");
  const user = Deno.env.get("SMTP_USER");
  const pass = Deno.env.get("SMTP_PASS");
  const fromEmail = Deno.env.get("SMTP_FROM_EMAIL");
  const fromName = Deno.env.get("SMTP_FROM_NAME") || "FACOM Service Desk";
  const secure = Deno.env.get("SMTP_SECURE") === "true";

  if (!host) throw new Error("SMTP_HOST não configurado.");
  if (!portStr) throw new Error("SMTP_PORT não configurado.");
  if (!user) throw new Error("SMTP_USER não configurado.");
  if (!pass) throw new Error("SMTP_PASS não configurado.");
  if (!fromEmail) throw new Error("SMTP_FROM_EMAIL não configurado.");

  const port = Number(portStr);
  const client = new SmtpClient();

  try {
    await client.connect({
      hostname: host,
      port: port,
      username: user,
      password: pass,
      tls: secure,
    });

    await client.send({
      from: fromEmail,
      fromName: fromName,
      to: to,
      subject: subject,
      content: content,
      html: html || content,
    });

    // Log success
    if (supabaseClient) {
      await supabaseClient.from("email_send_logs").insert({
        email_to: to,
        subject,
        status: "success",
        sent_by: sentBy,
        context,
      });
    }

    return { success: true };
  } catch (error: any) {
    console.error("Error sending email:", error);
    
    // Log error
    if (supabaseClient) {
      await supabaseClient.from("email_send_logs").insert({
        email_to: to,
        subject,
        status: "error",
        error_message: error.message,
        sent_by: sentBy,
        context,
      });
    }

    throw error;
  } finally {
    try {
      await client.close();
    } catch (e) {
      // Ignore close error
    }
  }
}
