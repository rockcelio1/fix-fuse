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
    console.log("send-email: Chamada recebida (via Lovable Emails)");

    const { to, type, subject: customSubject, message: customMessage } = await req.json();

    if (!to) {
      return new Response(
        JSON.stringify({ success: false, error: "Destinatário (to) não informado" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
      );
    }

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Determine subject and content based on type
    let subject = customSubject || "Notificação do Sistema - FACOM Service Desk";
    let content = customMessage || "Mensagem do sistema.";

    if (type === 'test') {
      subject = "Teste de envio - FACOM Service Desk";
      content = "Este é um e-mail de teste do sistema FACOM Service Desk. Se você recebeu esta mensagem, as configurações do Lovable Emails estão corretas.";
    }

    // Use the shared helper to queue the email
    const result = await sendEmail({
      to,
      subject,
      content,
      context: type || "general",
      supabaseClient: supabase
    });

    return new Response(
      JSON.stringify({ success: true, message: "E-mail enfileirado com sucesso pelo Lovable Emails." }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );

  } catch (error: any) {
    console.error("Erro no processamento:", error.message);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error.message || "Erro desconhecido ao processar e-mail" 
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );
  }
});
