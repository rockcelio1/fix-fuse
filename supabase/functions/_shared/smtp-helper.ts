import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";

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

  const client = new SMTPClient({
    connection: {
      hostname: host,
      port: port,
      tls: secure,
      auth: {
        username: user,
        password: pass,
      },
    },
  });

  try {
    await client.send({
      from: `"${fromName}" <${fromEmail}>`,
      to,
      subject,
      content,
      html: html || content,
    });

    // Log success
    await supabaseClient.from("email_send_logs").insert({
      email_to: to,
      subject,
      status: "success",
      sent_by: sentBy,
      context,
    });

    return { success: true };
  } catch (error: any) {
    console.error("Error sending email:", error);
    
    // Log error
    await supabaseClient.from("email_send_logs").insert({
      email_to: to,
      subject,
      status: "error",
      error_message: error.message,
      sent_by: sentBy,
      context,
    });

    throw error;
  } finally {
    try {
      await client.close();
    } catch (e) {
      // Ignore close error
    }
  }
}
