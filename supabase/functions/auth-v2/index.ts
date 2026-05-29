import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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

    const body = await req.json();
    const { action, email, password, fullName, phone, code, role } = body;

    if (action === "register") {
      let userId: string | null = null;

      const { data: authUser, error: authError } = await supabaseClient.auth.admin.createUser({
        email,
        password,
        email_confirm: false,
        user_metadata: { full_name: fullName, phone, role },
      });

      if (authError) {
        const isExisting = (authError as any).code === "email_exists" ||
          /already.*registered|already been registered/i.test(authError.message);

        if (!isExisting) throw authError;

        const { data: list } = await supabaseClient.auth.admin.listUsers();
        const existing = list?.users?.find((u: any) => u.email?.toLowerCase() === email.toLowerCase());

        if (!existing) throw authError;

        if (existing.email_confirmed_at) {
          return new Response(
            JSON.stringify({ success: false, error: "Este e-mail já está cadastrado. Faça login ou recupere sua senha." }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        await supabaseClient.auth.admin.updateUserById(existing.id, {
          password,
          user_metadata: { full_name: fullName, phone },
        });
        userId = existing.id;
      } else {
        userId = authUser.user.id;
      }

      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

      const encoder = new TextEncoder();
      const otpData = encoder.encode(otp);
      const hashBuffer = await crypto.subtle.digest("SHA-256", otpData);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const codeHash = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

      await supabaseClient.from("email_verification_codes").insert({
        user_id: userId,
        email,
        code_hash: codeHash,
        expires_at: expiresAt,
      });

      await sendEmail(supabaseClient, email, fullName, otp);

      return new Response(JSON.stringify({ success: true, userId }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "verify") {
      const { data: profile, error: profileError } = await supabaseClient
        .from("profiles")
        .select("id, status")
        .ilike("email", email)
        .maybeSingle();

      if (profileError || !profile) throw new Error("Usuário não encontrado.");

      const encoder = new TextEncoder();
      const otpData = encoder.encode(code);
      const hashBuffer = await crypto.subtle.digest("SHA-256", otpData);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const codeHash = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

      const { data: codeData, error: codeError } = await supabaseClient
        .from("email_verification_codes")
        .select("*")
        .eq("email", email)
        .eq("code_hash", codeHash)
        .eq("used", false)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (codeError || !codeData) {
        throw new Error("Código inválido ou expirado.");
      }

      await supabaseClient
        .from("email_verification_codes")
        .update({ used: true, used_at: new Date().toISOString() })
        .eq("id", codeData.id);

      await supabaseClient.auth.admin.updateUserById(codeData.user_id, {
        email_confirm: true,
      });

      await supabaseClient
        .from("profiles")
        .update({ 
          status: "active", 
          email_confirmed: true, 
          email_confirmed_at: new Date().toISOString() 
        })
        .eq("id", codeData.user_id);

      await supabaseClient.rpc("send_welcome_email", { p_user_id: codeData.user_id });

      await supabaseClient.from("user_audit_logs").insert({
        user_id: codeData.user_id,
        action: "email_confirmed",
        description: "E-mail confirmado via código OTP.",
      });

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "resend") {
      const { data: profile, error: profileError } = await supabaseClient
        .from("profiles")
        .select("id, full_name")
        .ilike("email", email)
        .maybeSingle();

      if (profileError || !profile) throw new Error("Usuário não encontrado.");

      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

      const encoder = new TextEncoder();
      const otpData = encoder.encode(otp);
      const hashBuffer = await crypto.subtle.digest("SHA-256", otpData);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const codeHash = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

      await supabaseClient.from("email_verification_codes").insert({
        user_id: profile.id,
        email,
        code_hash: codeHash,
        expires_at: expiresAt,
      });

      await sendEmail(supabaseClient, email, profile.full_name, otp);

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "forgot-password") {
      const { data: profile, error: profileError } = await supabaseClient
        .from("profiles")
        .select("id, full_name")
        .ilike("email", email)
        .maybeSingle();

      if (profileError || !profile) throw new Error("Usuário não encontrado.");

      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

      const encoder = new TextEncoder();
      const otpData = encoder.encode(otp);
      const hashBuffer = await crypto.subtle.digest("SHA-256", otpData);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const codeHash = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

      await supabaseClient.from("email_verification_codes").insert({
        user_id: profile.id,
        email,
        code_hash: codeHash,
        expires_at: expiresAt,
        context: 'password_recovery'
      });

      const subject = "Recuperação de senha - FACOM Service Desk";
      const html = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
          <p>Olá, ${profile.full_name || 'usuário'}.</p>
          <p>Recebemos uma solicitação para recuperação de senha.</p>
          <p>Use o código abaixo para criar uma nova senha:</p>
          <div style="text-align: center; margin: 30px 0; font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #2563eb;">
            ${otp}
          </div>
          <p>Este código expira em 15 minutos.</p>
          <p>Se você não solicitou esta recuperação, ignore esta mensagem.</p>
          <p style="margin-top: 40px; font-size: 14px; color: #111827; border-top: 1px solid #eee; padding-top: 20px;">
            Atenciosamente,<br><br>
            <strong>FACOM F de Almeida Construções LTDA</strong><br>
            Service Desk / Tecnologia da Informação<br><br>
            E-mail para contato: cpd@facom.com.br<br>
            WhatsApp: (27) 99922-0732<br><br>
            Este é um e-mail automático. Não responda diretamente esta mensagem.
          </p>
        </div>
      `;

      const { error } = await supabaseClient.functions.invoke("send-email", {
        body: { 
          to: email, 
          type: "recuperacao_senha", 
          message: otp,
          requester_name: profile.full_name
        }
      });

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "reset-password") {
      const { email, code, newPassword } = body;

      const encoder = new TextEncoder();
      const otpData = encoder.encode(code);
      const hashBuffer = await crypto.subtle.digest("SHA-256", otpData);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const codeHash = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

      const { data: codeData, error: codeError } = await supabaseClient
        .from("email_verification_codes")
        .select("*")
        .eq("email", email)
        .eq("code_hash", codeHash)
        .eq("used", false)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (codeError || !codeData) {
        throw new Error("Código inválido ou expirado.");
      }

      const { error: authError } = await supabaseClient.auth.admin.updateUserById(codeData.user_id, {
        password: newPassword,
      });

      if (authError) throw authError;

      await supabaseClient
        .from("email_verification_codes")
        .update({ used: true, used_at: new Date().toISOString() })
        .eq("id", codeData.id);

      await supabaseClient.from("user_audit_logs").insert({
        user_id: codeData.user_id,
        action: "password_reset",
        description: "Senha alterada via código de recuperação.",
      });

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Default response for unhandled actions
    return new Response(JSON.stringify({ success: false, error: "Ação inválida." }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (error: any) {
    console.error("Function error:", error);
    return new Response(JSON.stringify({ success: false, error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

async function sendEmail(supabaseClient: any, recipientEmail: string, fullName: string, otp: string) {
  const subject = "Código de confirmação - FACOM Service Desk";
  const html = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
      <p>Olá, ${fullName}.</p>
      <p>Seu código de confirmação é:</p>
      <div style="text-align: center; margin: 30px 0; font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #2563eb;">
        ${otp}
      </div>
      <p>Este código expira em 15 minutos.</p>
      <p>Se você não solicitou este cadastro, ignore esta mensagem.</p>
      <p style="margin-top: 40px; font-size: 14px; color: #111827; border-top: 1px solid #eee; padding-top: 20px;">
        Atenciosamente,<br><br>
        <strong>FACOM F de Almeida Construções LTDA</strong><br>
        Service Desk / Tecnologia da Informação<br><br>
        E-mail para contato: cpd@facom.com.br<br>
        WhatsApp: (27) 99922-0732<br><br>
        Este é um e-mail automático. Não responda diretamente esta mensagem.
      </p>
    </div>
  `;

  const { error } = await supabaseClient.functions.invoke("send-email", {
    body: { 
      to: recipientEmail, 
      type: "confirmacao_cadastro", 
      message: otp,
      requester_name: fullName
    }
  });

  if (error) {
    console.error("Error in sendEmail:", error);
    throw new Error("Erro ao enviar e-mail de confirmação.");
  }
}
