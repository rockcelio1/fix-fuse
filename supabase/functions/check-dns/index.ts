import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const domain = "chamado.facom.com.br";
    const subDomain = "notify.chamado.facom.com.br";
    const txtHost = `_lovable-email.${domain}`;
    
    const results = {
      txt_verification: false,
      ns_ns7: false,
      ns_ns8: false,
      verified: false,
      details: [] as any[],
    };

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabaseClient = (supabaseUrl && supabaseKey) ? createClient(supabaseUrl, supabaseKey) : null;

    const logDnsCheck = async (type: string, hostname: string, expected: string, found: string[], status: string, error?: string) => {
      if (supabaseClient) {
        await supabaseClient.from("dns_check_logs").insert({
          domain_checked: hostname,
          record_type: type,
          expected_value: expected,
          found_values: found,
          status: status,
          error_message: error
        });
      }
      results.details.push({ hostname, type, expected, found, status, error });
    };

    // Check TXT
    try {
      const txtRecords = await Deno.resolveDns(txtHost, "TXT");
      const foundValues = txtRecords.map(r => r.join(" "));
      const isOk = foundValues.some(v => v.startsWith("lovable_email_verify="));
      await logDnsCheck("TXT", txtHost, "lovable_email_verify=...", foundValues, isOk ? "found" : "mismatch");
      results.txt_verification = isOk;
    } catch (e) {
      await logDnsCheck("TXT", txtHost, "lovable_email_verify=...", [], "not_found", e.message);
    }

    // Check NS
    try {
      const nsRecords = await Deno.resolveDns(subDomain, "NS");
      results.ns_ns7 = nsRecords.includes("ns7.lovable.cloud");
      results.ns_ns8 = nsRecords.includes("ns8.lovable.cloud");
      
      await logDnsCheck("NS", subDomain, "ns7.lovable.cloud", nsRecords, results.ns_ns7 ? "found" : "mismatch");
      await logDnsCheck("NS", subDomain, "ns8.lovable.cloud", nsRecords, results.ns_ns8 ? "found" : "mismatch");
    } catch (e) {
      await logDnsCheck("NS", subDomain, "ns7.lovable.cloud, ns8.lovable.cloud", [], "not_found", e.message);
    }

    results.verified = results.txt_verification && results.ns_ns7 && results.ns_ns8;

    return new Response(JSON.stringify(results), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
