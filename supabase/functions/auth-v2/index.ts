import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
// Removed smtp-helper import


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

      // 1. Try to create auth user
      const { data: authUser, error: authError } = await supabaseClient.auth.admin.createUser({
        email,
        password,
        email_confirm: false,
        user_metadata: { full_name: fullName, phone, role },
      });

      if (authError) {
        // If user already exists, check if it's unconfirmed - if so, resend code
        const isExisting = (authError as any).code === "email_exists" ||
          /already.*registered|already been registered/i.test(authError.message);

        if (!isExisting) throw authError;

        // Find existing user
        const { data: list } = await supabaseClient.auth.admin.listUsers();
        const existing = list?.users?.find((u: any) => u.email?.toLowerCase() === email.toLowerCase());

        if (!existing) throw authError;

        if (existing.email_confirmed_at) {
          return new Response(
            JSON.stringify({ success: false, error: "Este e-mail já está cadastrado. Faça login ou recupere sua senha." }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // Unconfirmed: update password/metadata and resend code
        await supabaseClient.auth.admin.updateUserById(existing.id, {
          password,
          user_metadata: { full_name: fullName, phone },
        });
        userId = existing.id;
      } else {
        userId = authUser.user.id;
      }

      // 2. Generate 6-digit code
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

      const encoder = new TextEncoder();
      const data = encoder.encode(otp);
      const hashBuffer = await crypto.subtle.digest("SHA-256", data);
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
      const data = encoder.encode(code);
      const hashBuffer = await crypto.subtle.digest("SHA-256", data);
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

      // Send Welcome Email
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
      const data = encoder.encode(otp);
      const hashBuffer = await crypto.subtle.digest("SHA-256", data);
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

    if (action === "create-user") {
      const { data: authUser, error: authError } = await supabaseClient.auth.admin.createUser({
        email,
        password: password || "@@@123a",
        email_confirm: true,
        user_metadata: { full_name: fullName, phone },
      });

      if (authError) throw authError;

      const userId = authUser.user.id;
      
      if (role) {
        await supabaseClient.from("user_roles").insert({
          user_id: userId,
          role: role
        });
      }

      await supabaseClient.from("profiles").update({
        force_password_change: true,
        status: "active",
        email_confirmed: true,
        full_name: fullName,
        phone
      }).eq("id", userId);

      return new Response(JSON.stringify({ success: true, userId }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "delete-user") {
      const { userId } = body;
      const { error } = await supabaseClient.auth.admin.deleteUser(userId);
      if (error) throw error;

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "bulk-update-roles") {
      const { userIds, role: newRole } = body;
      
      for (const id of userIds) {
        await supabaseClient.from("user_roles").delete().eq("user_id", id);
        await supabaseClient.from("user_roles").insert({ user_id: id, role: newRole });
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "export-participants") {
      const { data: participants, error: participantsError } = await supabaseClient
        .from("participants")
        .select("*")
        .eq("is_active_system", true);

      if (participantsError) throw participantsError;

      const defaultPassword = "@@@123a";
      let imported = 0;
      let alreadyExists = 0;
      let errors = 0;

      for (const p of participants) {
        try {
          const { data: existingProfile } = await supabaseClient
            .from("profiles")
            .select("id")
            .ilike("email", p.email)
            .maybeSingle();

          if (existingProfile) {
            alreadyExists++;
            continue;
          }

          const { data: authUser, error: authError } = await supabaseClient.auth.admin.createUser({
            email: p.email,
            password: defaultPassword,
            email_confirm: true,
            user_metadata: { full_name: p.full_name, phone: p.phone },
          });

          if (authError) {
            console.error(`Error creating auth user for ${p.email}:`, authError);
            errors++;
            continue;
          }

          const userId = authUser.user.id;

          await supabaseClient
            .from("profiles")
            .update({
              full_name: p.full_name,
              status: "active",
              email_confirmed: true,
              email_confirmed_at: new Date().toISOString(),
              force_password_change: true,
              phone: p.phone,
              job_title: p.job_title,
              microsoft_user_id: p.microsoft_user_id
            })
            .eq("id", userId);

          const userRole = p.internal_role || "solicitante";
          await supabaseClient.from("user_roles").insert({
            user_id: userId,
            role: userRole
          });

          imported++;
        } catch (err) {
          console.error(`Failed to process participant ${p.email}:`, err);
          errors++;
        }
      }

      return new Response(JSON.stringify({ 
        success: true, 
        summary: { imported, alreadyExists, errors } 
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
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
      const data = encoder.encode(otp);
      const hashBuffer = await crypto.subtle.digest("SHA-256", data);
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
          <p>Olá, ${profile.full_name || 'Usuário'}.</p>
          <p>Recebemos uma solicitação para recuperação de senha.</p>
          <p>Use o código abaixo para criar uma nova senha:</p>
          <div style="text-align: center; margin: 30px 0; font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #2563eb;">
            ${otp}
          </div>
          <p>Este código expira em 15 minutos.</p>
          <p>Se você não solicitou esta recuperação, ignore esta mensagem.</p>
          <p style="margin-top: 40px; font-size: 12px; color: #666; border-top: 1px solid #eee; padding-top: 20px;">
            FACOM F de Almeida Construcoes LTDA
          </p>
        </div>
      `;

      await supabaseClient.rpc("enqueue_email", {
        message: {
          to: email,
          subject,
          html,
          context: "password_recovery"
        }
      });

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "reset-password") {
      const { email, code, newPassword } = body;

      const encoder = new TextEncoder();
      const data = encoder.encode(code);
      const hashBuffer = await crypto.subtle.digest("SHA-256", data);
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

      // Update auth user password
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

    throw new Error("Ação inválida.");
    }

    throw new Error("Ação inválida.");

  } catch (error) {
    console.error("Function error:", error);
    return new Response(JSON.stringify({ success: false, error: error.message }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

async function sendEmail(supabaseClient: any, recipientEmail: string, fullName: string, otp: string) {
  try {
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
        <p style="margin-top: 40px; font-size: 12px; color: #666; border-top: 1px solid #eee; padding-top: 20px;">
          FACOM F de Almeida Construcoes LTDA
        </p>
      </div>
    `;

    const { data, error } = await supabaseClient.rpc("enqueue_email", {
      message: {
        to: recipientEmail,
        subject,
        html,
        context: "verification"
      }
    });

    if (error) throw error;
  } catch (err) {
    console.error("Error in sendEmail:", err);
    throw new Error("Erro ao enviar e-mail de confirmação.");
  }
}

