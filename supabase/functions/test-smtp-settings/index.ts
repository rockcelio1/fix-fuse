import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";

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

    const { data: smtpSettings, error: smtpError } = await adminClient
      .from("smtp_settings")
      .select("*")
      .eq("is_active", true)
      .maybeSingle();

    if (smtpError || !smtpSettings) {
      throw new Error("Configurações SMTP não encontradas ou inativas.");
    }

    const client = new SmtpClient();
    let status = 'failure';
    let errorMessage = '';

    try {
      const port = Number(smtpSettings.port) || 587;
      const encryption = smtpSettings.encryption?.toLowerCase();

      if (encryption === 'ssl' || port === 465) {
        await client.connectTLS({
          hostname: smtpSettings.host,
          port: port,
          username: smtpSettings.user,
          password: smtpSettings.password,
        });
      } else {
        await client.connect({
          hostname: smtpSettings.host,
          port: port,
          username: smtpSettings.user,
          password: smtpSettings.password,
        });
      }

      const subject = "Teste de Configuração de E-mail - FACOM";
      const content = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 40px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff;">
          <h1 style="color: #10b981; text-align: center;">Conexão SMTP Bem-sucedida!</h1>
          <p>Este é um e-mail de teste enviado pela Central de Serviços FACOM.</p>
          <p>Se você recebeu este e-mail, as configurações de SMTP estão funcionando corretamente.</p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
          <p style="font-size: 12px; color: #666; text-align: center;">&copy; 2026 FACOM Central</p>
        </div>
      `;

      await client.send({
        from: smtpSettings.sender_email || smtpSettings.user,
        to: testEmail,
        subject,
        content: content,
        html: content,
      });

      status = 'success';
    } catch (err) {
      errorMessage = err.message;
      throw err;
    } finally {
      try { await client.close(); } catch (_) { /* ignore */ }
      
      // Log test result using service role
      await adminClient.from('smtp_test_logs').insert([{
        smtp_setting_id: smtpSettings.id,
        test_email: testEmail,
        status,
        message: errorMessage || "Sucesso",
        tested_by: user.id
      }]);
    }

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
