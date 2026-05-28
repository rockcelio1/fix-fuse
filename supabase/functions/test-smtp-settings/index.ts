import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendEmail as smtpSendEmail } from "../_shared/smtp-helper.ts";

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
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      {
        global: {
          headers: { Authorization: req.headers.get("Authorization")! },
        },
      }
    );

    // Get user from auth
    const {
      data: { user },
      error: userError,
    } = await supabaseClient.auth.getUser();

    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check if user is admin
    const { data: profile } = await supabaseClient
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    const allowedRoles = ["admin", "administrador", "administrator"];
    if (!profile || !allowedRoles.includes(profile.role?.toLowerCase())) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { testEmail } = await req.json();
    if (!testEmail) {
      throw new Error("E-mail de teste não fornecido.");
    }

    // Use service role to get SMTP settings
    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const subject = "Teste de envio - FACOM Service Desk";
    const body = "Este é um e-mail de teste do sistema FACOM Service Desk.\n\nSe você recebeu esta mensagem, o envio de e-mail está funcionando corretamente.";
    const html = `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 40px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff;">
        <h1 style="color: #2563eb; text-align: center;">FACOM Service Desk</h1>
        <p style="font-size: 16px; line-height: 1.6;">Este é um e-mail de teste do sistema <strong>FACOM Service Desk</strong>.</p>
        <p style="font-size: 16px; line-height: 1.6;">Se você recebeu esta mensagem, o envio de e-mail está funcionando corretamente.</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
        <p style="font-size: 12px; color: #666; text-align: center;">&copy; 2026 FACOM Central</p>
      </div>
    `;

    await smtpSendEmail({
      to: testEmail,
      subject,
      content: body,
      html,
      context: "test",
      sentBy: user.id,
      supabaseClient: adminClient,
    });

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });


    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Test SMTP error:", error);
    return new Response(JSON.stringify({ success: false, error: error.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
