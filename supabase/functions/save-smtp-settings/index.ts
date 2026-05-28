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
    const { data: profile, error: profileError } = await supabaseClient
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    const allowedRoles = ["admin", "administrador", "administrator"];
    if (profileError || !profile || !allowedRoles.includes(profile.role?.toLowerCase())) {
      return new Response(JSON.stringify({ error: "Forbidden: Admins only" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Now use service role to bypass RLS
    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const smtpData = await req.json();

    // Ensure is_active is true for the new/updated config
    smtpData.is_active = true;

    // First, deactivate all other SMTP settings if this one is being set to active
    await adminClient
      .from("smtp_settings")
      .update({ is_active: false })
      .neq("id", smtpData.id || "00000000-0000-0000-0000-000000000000");

    let result;
    if (smtpData.id) {
      // Update existing
      const updatePayload: any = {
        host: smtpData.host,
        port: smtpData.port,
        user: smtpData.user,
        encryption: smtpData.encryption,
        sender_email: smtpData.sender_email,
        is_active: true
      };

      // Only update password if provided
      if (smtpData.password && smtpData.password.trim() !== "") {
        updatePayload.password = smtpData.password;
      }

      result = await adminClient
        .from("smtp_settings")
        .update(updatePayload)
        .eq("id", smtpData.id)
        .select()
        .single();
    } else {
      // Insert new
      result = await adminClient
        .from("smtp_settings")
        .insert([{
          host: smtpData.host,
          port: smtpData.port,
          user: smtpData.user,
          password: smtpData.password,
          encryption: smtpData.encryption,
          sender_email: smtpData.sender_email,
          is_active: true
        }])
        .select()
        .single();
    }

    if (result.error) {
      throw result.error;
    }

    return new Response(JSON.stringify({ success: true, data: result.data }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ success: false, error: error.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
