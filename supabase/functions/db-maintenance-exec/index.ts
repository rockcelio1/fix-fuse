// Edge function: db-maintenance-exec
// Executa apenas comandos da whitelist (VACUUM sem FULL, CREATE INDEX CONCURRENTLY)
// usando conexão direta com o banco para permitir execução fora de transação.
// Toda chamada exige administrador autenticado.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import postgres from "https://deno.land/x/postgresjs@v3.4.4/mod.js";
import { requireAuth } from "../_shared/auth-guard.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const SAFE_NAME = /^[a-z_][a-z0-9_]{0,62}$/;
const FORBIDDEN = /\b(drop|truncate|delete|alter|grant|revoke|reindex|cluster|create\s+role|alter\s+role|copy|do\s+\$\$|execute|reset|set\s+role|comment)\b/i;

async function getSql() {
  const url = Deno.env.get("SUPABASE_DB_URL");
  if (!url) throw new Error("SUPABASE_DB_URL ausente");
  return postgres(url, { max: 2, prepare: false, idle_timeout: 5 });
}

async function tableExists(sql: any, table: string) {
  const rows = await sql`
    SELECT 1 FROM information_schema.tables
    WHERE table_schema='public' AND table_type='BASE TABLE' AND table_name=${table}
  `;
  return rows.length > 0;
}

async function columnsExist(sql: any, table: string, columns: string[]) {
  const rows = await sql`
    SELECT column_name FROM information_schema.columns
    WHERE table_schema='public' AND table_name=${table}
      AND column_name = ANY(${columns})
  `;
  return rows.length === columns.length;
}

async function similarIndexExists(sql: any, table: string, columns: string[]) {
  // Verifica se já existe índice cobrindo exatamente as mesmas colunas (mesma ordem)
  const rows = await sql`
    SELECT i.indexname, pg_get_indexdef(c.oid) AS def
    FROM pg_indexes i
    JOIN pg_class c ON c.relname = i.indexname AND c.relkind = 'i'
    WHERE i.schemaname='public' AND i.tablename=${table}
  `;
  const colsLower = columns.map(c => c.toLowerCase());
  for (const r of rows) {
    const def = String(r.def).toLowerCase();
    const m = def.match(/\(([^)]+)\)/);
    if (!m) continue;
    const idxCols = m[1].split(",").map(s => s.trim().replace(/\s+(asc|desc|nulls\s+(first|last))/g, ""));
    if (idxCols.length === colsLower.length && idxCols.every((c, i) => c === colsLower[i])) {
      return r.indexname as string;
    }
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const guard = await requireAuth(req, { requireAdmin: true });
  if (!guard.ok) return json({ error: guard.error }, guard.status);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const action = String(body?.action || "");

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  let sql: any = null;
  try {
    sql = await getSql();

    if (action === "vacuum_table") {
      const table = String(body?.table || "");
      if (!SAFE_NAME.test(table)) return json({ error: "invalid_table_name" }, 400);
      if (!(await tableExists(sql, table))) return json({ error: "table_not_found" }, 404);
      const started = Date.now();
      // VACUUM (ANALYZE) — sem FULL, fora de transação (autocommit do driver)
      await sql.unsafe(`VACUUM (ANALYZE) public."${table}"`);
      const duration = Date.now() - started;
      return json({ ok: true, table, duration_ms: duration });
    }

    if (action === "create_index") {
      const recommendationId = String(body?.recommendation_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(recommendationId)) return json({ error: "invalid_recommendation_id" }, 400);

      const { data: rec, error: recErr } = await supabase
        .from("database_index_recommendations")
        .select("*")
        .eq("id", recommendationId)
        .maybeSingle();
      if (recErr || !rec) return json({ error: "recommendation_not_found" }, 404);
      if (rec.status === "created") return json({ error: "already_created" }, 409);
      if (rec.status === "rejected" || rec.status === "archived") {
        return json({ error: "recommendation_not_actionable" }, 409);
      }

      const table = String(rec.table_name);
      const columns: string[] = Array.isArray(rec.columns) ? rec.columns : [];
      if (!SAFE_NAME.test(table)) return json({ error: "invalid_table_name" }, 400);
      if (!columns.length || !columns.every(c => SAFE_NAME.test(c))) {
        return json({ error: "invalid_columns" }, 400);
      }
      if (!(await tableExists(sql, table))) return json({ error: "table_not_found" }, 404);
      if (!(await columnsExist(sql, table, columns))) return json({ error: "columns_not_found" }, 404);

      const similar = await similarIndexExists(sql, table, columns);
      if (similar) {
        await supabase
          .from("database_index_recommendations")
          .update({
            status: "archived",
            existing_similar_index: similar,
            reviewed_by: guard.userId,
            reviewed_at: new Date().toISOString(),
          })
          .eq("id", recommendationId);
        return json({ ok: false, reason: "similar_index_exists", existing: similar }, 200);
      }

      const indexName = `ix_dbmaint_${table.slice(0, 20)}_${columns.join("_").slice(0, 24)}_${recommendationId.slice(0, 8)}`.toLowerCase();
      if (!SAFE_NAME.test(indexName)) return json({ error: "invalid_generated_index_name" }, 500);
      const cmd = `CREATE INDEX CONCURRENTLY IF NOT EXISTS "${indexName}" ON public."${table}" (${columns.map(c => `"${c}"`).join(", ")})`;
      if (FORBIDDEN.test(cmd.replace(/create\s+index/i, ""))) {
        return json({ error: "forbidden_command" }, 400);
      }
      const started = Date.now();
      await sql.unsafe(cmd);
      const duration = Date.now() - started;

      await supabase
        .from("database_index_recommendations")
        .update({
          status: "created",
          created_index_name: indexName,
          reviewed_by: guard.userId,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", recommendationId);

      return json({ ok: true, index_name: indexName, duration_ms: duration });
    }

    return json({ error: "unknown_action" }, 400);
  } catch (e: any) {
    return json({ error: e?.message ?? String(e) }, 500);
  } finally {
    if (sql) { try { await sql.end({ timeout: 1 }); } catch (_) {} }
  }
});
