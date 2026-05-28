import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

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
    
    const results = {
      txt_verification: false,
      ns_ns7: false,
      ns_ns8: false,
      verified: false,
      errors: [] as string[],
    };

    // Check TXT
    try {
      const txtRecords = await Deno.resolveDns(`_lovable-email.${domain}`, "TXT");
      results.txt_verification = txtRecords.some(r => r[0].startsWith("lovable_email_verify="));
    } catch (e) {
      results.errors.push(`TXT record not found: ${e.message}`);
    }

    // Check NS
    try {
      const nsRecords = await Deno.resolveDns(subDomain, "NS");
      results.ns_ns7 = nsRecords.includes("ns7.lovable.cloud");
      results.ns_ns8 = nsRecords.includes("ns8.lovable.cloud");
    } catch (e) {
      results.errors.push(`NS records not found: ${e.message}`);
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
