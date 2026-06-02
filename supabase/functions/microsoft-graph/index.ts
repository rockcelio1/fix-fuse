import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireAuth } from "../_shared/auth-guard.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const guard = await requireAuth(req, { requireAdmin: true });
    if (!guard.ok) {
      return new Response(JSON.stringify({ success: false, error: guard.error }), {
        status: guard.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const { action, params } = await req.json();

    // 1. Get Settings - ALWAYS read from DB, never trust request body for credentials
    let activeSettings: any = null;
    {
      const { data, error: fetchError } = await supabaseClient
        .from("microsoft_365_settings")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      
      if (fetchError) {
        console.error("Error fetching settings:", fetchError);
        throw new Error("Erro ao buscar configurações no banco de dados.");
      }
      activeSettings = data;
    }
      const { data, error: fetchError } = await supabaseClient
        .from("microsoft_365_settings")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      
      if (fetchError) {
        console.error("Error fetching settings:", fetchError);
        throw new Error("Erro ao buscar configurações no banco de dados.");
      }
      activeSettings = data;
    }

    if (!activeSettings?.tenant_id || !activeSettings?.client_id || !activeSettings?.client_secret) {
      console.error("Incomplete settings:", activeSettings);
      throw new Error("Configurações do Microsoft 365 incompletas ou não encontradas. Verifique o Painel de Configuração.");
    }

    const { tenant_id, client_id, client_secret } = activeSettings;

    // 2. Get OAuth Token (Client Credentials)
    const getToken = async () => {
      const response = await fetch(
        `https://login.microsoftonline.com/${tenant_id}/oauth2/v2.0/token`,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            client_id,
            client_secret,
            scope: "https://graph.microsoft.com/.default",
            grant_type: "client_credentials",
          }),
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error_description || data.error);
      return data.access_token;
    };

    if (action === "test-connection") {
      await getToken();
      return new Response(JSON.stringify({ success: true, message: "Conexão realizada com sucesso." }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const accessToken = await getToken();

    // 3. Handle Actions
    if (action === "list-domains") {
      const response = await fetch("https://graph.microsoft.com/v1.0/domains", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error?.message || "Falha ao carregar domínios do Microsoft 365.");
      }
      return new Response(JSON.stringify({ success: true, domains: data.value ?? [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "list-users") {
      const domains = params?.domains;
      let url = "https://graph.microsoft.com/v1.0/users?$select=id,displayName,mail,userPrincipalName,mobilePhone,businessPhones,jobTitle,department,officeLocation,accountEnabled&$top=500";
      
      if (domains && Array.isArray(domains) && domains.length > 0) {
        const domainFilters = domains.map(domain => `endsWith(mail,'@${domain}') or endsWith(userPrincipalName,'@${domain}')`);
        url += `&$filter=${domainFilters.join(' or ')}`;
      } else if (params?.domain) {
        url += `&$filter=endsWith(mail,'@${params.domain}') or endsWith(userPrincipalName,'@${params.domain}')`;
      }

      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          ConsistencyLevel: "eventual",
        },
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error?.message || "Falha ao buscar usuários do Microsoft 365.");
      }
      return new Response(JSON.stringify({ success: true, users: data.value ?? [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "list-groups") {
      const response = await fetch("https://graph.microsoft.com/v1.0/groups?$select=id,displayName,description", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await response.json();
      return new Response(JSON.stringify({ success: true, groups: data.value }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "import-users") {
      const { users, domains } = params;
      const domain = Array.isArray(domains) ? domains.join(', ') : (params.domain || 'N/A');
      const startTime = Date.now();

      // Build participants payload
      const participantsPayload = users.map((u: any) => {
        const email = u.mail || u.userPrincipalName;
        const data: any = {
          microsoft_user_id: u.id,
          full_name: u.displayName,
          email,
          email_login: u.userPrincipalName,
          is_active_microsoft: u.accountEnabled,
          origin: 'office_365',
          last_sync_at: new Date().toISOString(),
        };
        if (u.businessPhones?.[0]) data.phone = u.businessPhones[0];
        if (u.mobilePhone) data.mobile_whatsapp = u.mobilePhone;
        if (u.jobTitle) data.job_title = u.jobTitle;
        if (u.department) data.department = u.department;
        if (u.officeLocation) data.location = u.officeLocation;
        return data;
      });

      // Check existing emails to compute imported vs updated counts
      const emails = participantsPayload.map((p: any) => p.email).filter(Boolean);
      const { data: existingParts } = await supabaseClient
        .from("participants")
        .select("email")
        .in("email", emails);
      const existingEmails = new Set((existingParts ?? []).map((r: any) => r.email));
      const imported = participantsPayload.filter((p: any) => !existingEmails.has(p.email)).length;
      const updated = participantsPayload.length - imported;

      // Batch upsert participants by email
      const { error: partErr } = await supabaseClient
        .from("participants")
        .upsert(participantsPayload, { onConflict: "email" });
      if (partErr) throw partErr;

      // Batch upsert profiles by email
      // We also ensure these users can log in by ensuring they have a profile
      const profilesPayload = users.map((u: any) => ({
        id: crypto.randomUUID(), // This will be overwritten if email matches due to upsert logic or manual check
        microsoft_user_id: u.id,
        full_name: u.displayName,
        email: u.mail || u.userPrincipalName,
        job_title: u.jobTitle,
        is_active: u.accountEnabled,
        phone: u.businessPhones?.[0] || u.mobilePhone,
        updated_at: new Date().toISOString(),
      }));

      for (const prof of profilesPayload) {
        const { data: existingProf } = await supabaseClient
          .from("profiles")
          .select("id")
          .eq("email", prof.email)
          .maybeSingle();
        
        let profileId = prof.id;
        if (existingProf) {
          profileId = existingProf.id;
          const { id, ...updateData } = prof;
          await supabaseClient.from("profiles").update(updateData).eq("id", profileId);
        } else {
          await supabaseClient.from("profiles").insert(prof);
        }

        // Ensure user has a default role 'solicitante'
        const { data: existingRole } = await supabaseClient
          .from("user_roles")
          .select("role")
          .eq("user_id", profileId)
          .maybeSingle();
        
        if (!existingRole) {
          await supabaseClient.from("user_roles").insert({
            user_id: profileId,
            role: 'solicitante'
          });
        }
      }


      await supabaseClient.from("microsoft_365_sync_history").insert({
        domain,
        total_found: users.length,
        total_imported: imported,
        total_updated: updated,
        total_ignored: 0,
        status: 'success',
        execution_time_ms: Date.now() - startTime
      });

      return new Response(JSON.stringify({ success: true, summary: { imported, updated, ignored: 0 } }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    throw new Error("Ação não suportada.");
  } catch (error) {
    return new Response(JSON.stringify({ success: false, error: error.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
