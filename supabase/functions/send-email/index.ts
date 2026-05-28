import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendEmail } from "../_shared/smtp-helper.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders, status: 200 });
  }

  try {
    console.log("send-email: Chamada recebida");
    console.log("Método:", req.method);

    // Initial check for required env vars to provide fast failure feedback
    const requiredVars = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM_EMAIL"];
    for (const v of requiredVars) {
      if (!Deno.env.get(v)) {
        console.error(`Erro: Variável ${v} não configurada.`);
        return new Response(
          JSON.stringify({ success: false, error: `${v} não configurado` }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
        );
      }
    }

    const { to, type, subject: customSubject, message: customMessage } = await req.json();

    if (!to) {
      return new Response(
        JSON.stringify({ success: false, error: "Destinatário (to) não informado" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
      );
    }

    console.log("Destinatário recebido:", to);
    console.log("Tipo de e-mail:", type);
    console.log("SMTP_HOST configurado:", Deno.env.get("SMTP_HOST"));
    console.log("SMTP_PORT configurado:", Deno.env.get("SMTP_PORT"));
    console.log("SMTP_USER configurado:", Deno.env.get("SMTP_USER"));
    console.log("SMTP_PASS configurado:", Deno.env.get("SMTP_PASS") ? "SIM (valor oculto)" : "NÃO");

    // Initialize Supabase client to log the operation
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Determine subject and content based on type
    let subject = customSubject || "Notificação do Sistema - FACOM Service Desk";
    let content = customMessage || "Mensagem do sistema.";

    if (type === 'test') {
      subject = "Teste de envio - FACOM Service Desk";
      content = "Este é um e-mail de teste do sistema FACOM Service Desk. Se você recebeu esta mensagem, as configurações de SMTP estão corretas.";
    }

    // Use the shared helper to send the email
    const result = await sendEmail({
      to,
      subject,
      content,
      context: type || "general",
      supabaseClient: supabase
    });

    console.log("E-mail enviado com sucesso para:", to);

    return new Response(
      JSON.stringify({ success: true, message: "E-mail enviado com sucesso." }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );

  } catch (error: any) {
    console.error("Erro real do envio:", error.message);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error.message || "Erro desconhecido ao enviar e-mail" 
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );
  }
});
