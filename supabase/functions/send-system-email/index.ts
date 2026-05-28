import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendEmail } from "../_shared/smtp-helper.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  console.log("Edge Function 'send-system-email' called");

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: { Authorization: req.headers.get("Authorization")! },
      },
    });

    // Get user from auth
    const {
      data: { user },
      error: userError,
    } = await supabaseClient.auth.getUser();

    if (userError || !user) {
      console.error("Authentication error:", userError);
      return new Response(JSON.stringify({ success: false, error: "Usuário não autenticado." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    console.log(`Authenticated user: ${user.email} (${user.id})`);

    // Check if user is admin
    const { data: profile } = await supabaseClient
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    const allowedRoles = ["admin", "administrador", "administrator"];
    if (!profile || !allowedRoles.includes(profile.role?.toLowerCase())) {
      console.warn(`Access denied for user ${user.email}: role ${profile?.role}`);
      return new Response(JSON.stringify({ success: false, error: "Acesso negado. Apenas administradores podem enviar e-mails de sistema." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { to, subject, message } = await req.json();
    
    if (!to) throw new Error("Destinatário (to) não fornecido.");
    if (!subject) throw new Error("Assunto (subject) não fornecido.");
    if (!message) throw new Error("Mensagem (message) não fornecida.");

    console.log(`Attempting to send email to: ${to}`);

    // SMTP Variable Validation
    const smtpVars = [
      "SMTP_HOST",
      "SMTP_PORT",
      "SMTP_USER",
      "SMTP_PASS",
      "SMTP_FROM_EMAIL",
      "SMTP_FROM_NAME",
    ];

    for (const v of smtpVars) {
      if (!Deno.env.get(v)) {
        console.error(`Missing SMTP secret: ${v}`);
        return new Response(JSON.stringify({ success: false, error: `Variável ${v} não configurada no backend.` }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    await sendEmail({
      to,
      subject,
      content: message,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 40px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff;">
          <h1 style="color: #2563eb; text-align: center;">FACOM Service Desk</h1>
          <div style="font-size: 16px; line-height: 1.6; color: #1e293b;">
            ${message.replace(/\n/g, '<br>')}
          </div>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
          <p style="font-size: 12px; color: #64748b; text-align: center;">&copy; 2026 FACOM Central</p>
        </div>
      `,
      context: "system_test",
      sentBy: user.id,
      supabaseClient: adminClient,
    });

    console.log("Email sent successfully");

    return new Response(JSON.stringify({ 
      success: true, 
      message: "E-mail enviado com sucesso." 
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (error: any) {
    console.error("Send system email error:", error);
    return new Response(JSON.stringify({ 
      success: false, 
      error: error.message || "Erro interno ao processar envio." 
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});