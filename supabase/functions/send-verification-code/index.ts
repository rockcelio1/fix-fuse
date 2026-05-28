import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendEmail } from "../_shared/smtp-helper.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const { email, fullName, otp } = await req.json();

    if (!email || !fullName || !otp) {
      throw new Error("Missing parameters (email, fullName, otp).");
    }

    const subject = "Código de confirmação - FACOM Service Desk";
    const body = `Olá, ${fullName}.\n\nSeu código de confirmação é: ${otp}\n\nEste código expira em 15 minutos.`;
    const html = `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
        <p>Olá, ${fullName}.</p>
        <p>Seu código de confirmação é:</p>
        <div style="text-align: center; margin: 30px 0; font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #2563eb;">
          ${otp}
        </div>
        <p>Este código expira em 15 minutos.</p>
        <p>Se você não solicitou este cadastro, ignore esta mensagem.</p>
        <p style="margin-top: 40px; font-size: 12px; color: #666; border-top: 1px solid #eee; padding-top: 20px;">
          FACOM F de Almeida Construcoes LTDA
        </p>
      </div>
    `;

    await sendEmail({
      to: email,
      subject,
      content: body,
      html,
      context: "verification",
      supabaseClient,
    });

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("Send verification code error:", error);
    return new Response(JSON.stringify({ success: false, error: error.message }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
