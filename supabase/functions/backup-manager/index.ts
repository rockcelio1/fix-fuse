import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireAuth } from "../_shared/auth-guard.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const guard = await requireAuth(req, { requireAdmin: true });
    if (!guard.ok) {
      return new Response(JSON.stringify({ error: guard.error }), {
        status: guard.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { action, table_name } = await req.json();

    if (action === "export_full") {
      // Exportação de todas as tabelas principais em JSON
      const tables = ["profiles", "tickets", "ticket_comments", "ticket_categories", "ticket_subcategories", "help_articles"];
      const exportData: Record<string, any> = {};

      for (const table of tables) {
        const { data } = await supabase.from(table).select("*");
        exportData[table] = data;
      }

      // Registrar job de backup
      const { data: job } = await supabase.from('backup_jobs').insert({
        backup_type: 'manual',
        status: 'completed',
        file_size: JSON.stringify(exportData).length
      }).select().single();

      return new Response(JSON.stringify({ success: true, data: exportData, job_id: job?.id }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Ação não suportada" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
