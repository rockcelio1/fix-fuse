import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4";
import { requireCronAuth } from "../_shared/cron-auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const denied = await requireCronAuth(req, corsHeaders);
  if (denied) return denied;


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

    const normalizeDnsValue = (val: string) => {
      let normalized = val.trim().toLowerCase();
      if (normalized.endsWith(".")) {
        normalized = normalized.slice(0, -1);
      }
      return normalized;
    };

    const logDnsCheck = async (type: string, hostname: string, expected: string, found: string[], status: string, error?: string) => {
      const normalizedFound = found.map(normalizeDnsValue);
      const normalizedExpected = normalizeDnsValue(expected);
      
      // Re-evaluate status based on normalization if it's not already 'not_found' or 'error'
      let finalStatus = status;
      if (status === "mismatch" && normalizedFound.includes(normalizedExpected)) {
        finalStatus = "found";
      }

      if (supabaseClient) {
        await supabaseClient.from("dns_check_logs").insert({
          domain_checked: hostname,
          record_type: type,
          expected_value: expected,
          found_values: found, // keep original for reference
          found_values_original: found,
          found_values_normalized: normalizedFound,
          status: finalStatus,
          error_message: error
        });
      }
      results.details.push({ hostname, type, expected, found, normalizedFound, status: finalStatus, error });
      return finalStatus === "found";
    };

    // Check TXT
    try {
      const txtRecords = await Deno.resolveDns(txtHost, "TXT");
      const foundValues = txtRecords.map(r => r.join(" "));
      const isOk = foundValues.some(v => v.includes("lovable_email_verify="));
      results.txt_verification = await logDnsCheck("TXT", txtHost, "lovable_email_verify=...", foundValues, isOk ? "found" : "mismatch");
    } catch (e) {
      results.txt_verification = await logDnsCheck("TXT", txtHost, "lovable_email_verify=...", [], "not_found", e.message);
    }

    // Check NS
    try {
      const nsRecords = await Deno.resolveDns(subDomain, "NS");
      const isNs7Ok = nsRecords.map(normalizeDnsValue).includes("ns7.lovable.cloud");
      const isNs8Ok = nsRecords.map(normalizeDnsValue).includes("ns8.lovable.cloud");
      
      results.ns_ns7 = await logDnsCheck("NS", subDomain, "ns7.lovable.cloud", nsRecords, isNs7Ok ? "found" : "mismatch");
      results.ns_ns8 = await logDnsCheck("NS", subDomain, "ns8.lovable.cloud", nsRecords, isNs8Ok ? "found" : "mismatch");
    } catch (e) {
      results.ns_ns7 = await logDnsCheck("NS", subDomain, "ns7.lovable.cloud", [], "not_found", e.message);
      results.ns_ns8 = await logDnsCheck("NS", subDomain, "ns8.lovable.cloud", [], "not_found", e.message);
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
