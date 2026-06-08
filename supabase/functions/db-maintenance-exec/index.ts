// Edge function: db-maintenance-exec
// Executa apenas comandos da whitelist (VACUUM sem FULL, CREATE INDEX CONCURRENTLY).
// Toda chamada exige administrador autenticado.
// Padroniza correlationId, checa GRANTs e registra auditoria.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import postgres from "https://deno.land/x/postgresjs@v3.4.4/mod.js";

type GuardResult =
  | { ok: true; userId: string; isAdmin: boolean; isStaff: boolean }
  | { ok: false; status: number; error: string }

async function requireAuth(
  req: Request,
  opts: { requireAdmin?: boolean; requireStaff?: boolean } = {}
): Promise<GuardResult> {
  const authHeader = req.headers.get("Authorization") ?? ""
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : ""
  if (!token) return { ok: false, status: 401, error: "Não autenticado." }
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
  )
  const { data: userData, error: userErr } = await supabase.auth.getUser(token)
  if (userErr || !userData?.user) return { ok: false, status: 401, error: "Token inválido." }
  const userId = userData.user.id
  const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId)
  const roleSet = new Set((roles ?? []).map((r: any) => r.role))
  const isAdmin = roleSet.has("administrador")
  const isStaff = isAdmin || roleSet.has("coordenador") || roleSet.has("tecnico")
  if (opts.requireAdmin && !isAdmin) return { ok: false, status: 403, error: "Acesso restrito a administradores." }
  if (opts.requireStaff && !isStaff) return { ok: false, status: 403, error: "Acesso restrito à equipe técnica." }
  return { ok: true, userId, isAdmin, isStaff }
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-correlation-id",
};

const SAFE_NAME = /^[a-z_][a-z0-9_]{0,62}$/;
const FORBIDDEN = /\b(drop|truncate|delete|alter|grant|revoke|reindex|cluster|create\s+role|alter\s+role|copy|do\s+\$\$|execute|reset|set\s+role|comment)\b/i;

type LogLevel = "info" | "warn" | "error";

function makeLogger(correlationId: string) {
  return (level: LogLevel, msg: string, extra: Record<string, unknown> = {}) => {
    const payload = { fn: "db-maintenance-exec", correlationId, level, msg, ...extra };
    const fn = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
    try { fn(JSON.stringify(payload)); } catch { /* noop */ }
  };
}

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

async function checkGrants(supabase: any, tables: string[]): Promise<{
  ok: boolean;
  missing_grants: Array<{ table: string; missing: string[] }>;
  fix_sql: string;
}> {
  const { data, error } = await supabase.rpc("db_maint_check_grants", { p_tables: tables });
  if (error) throw new Error("grant_check_failed: " + error.message);
  return data ?? { ok: true, missing_grants: [], fix_sql: "" };
}

async function startAudit(
  supabase: any,
  operation: string,
  correlationId: string,
  userId: string,
  params: Record<string, unknown>,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("maintenance_audit_log")
    .insert({
      operation,
      correlation_id: correlationId,
      initiated_by: userId,
      params,
      status: "started",
    })
    .select("id")
    .single();
  if (error) return null;
  return data?.id ?? null;
}

async function finishAudit(
  supabase: any,
  auditId: string | null,
  startedAt: number,
  status: "succeeded" | "failed" | "forbidden",
  result: Record<string, unknown>,
  errorMessage?: string | null,
) {
  if (!auditId) return;
  const duration_ms = Date.now() - startedAt;
  await supabase
    .from("maintenance_audit_log")
    .update({
      status,
      result,
      error_message: errorMessage ?? null,
      finished_at: new Date().toISOString(),
      duration_ms,
    })
    .eq("id", auditId);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const correlationId = req.headers.get("x-correlation-id") ?? (globalThis.crypto?.randomUUID?.() ?? `cid-${Date.now()}`);
  const log = makeLogger(correlationId);
  const respHeaders = { ...corsHeaders, "Content-Type": "application/json", "x-correlation-id": correlationId };
  const json = (body: Record<string, unknown>, status = 200) =>
    new Response(JSON.stringify({ correlationId, ...body }), { status, headers: respHeaders });

  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const guard = await requireAuth(req, { requireAdmin: true });
  if (!guard.ok) {
    log("warn", "auth_failed", { status: guard.status });
    return json({ error: guard.error }, guard.status);
  }

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const action = String(body?.action || "");
  log("info", "request_received", { userId: guard.userId, action, bodyKeys: Object.keys(body ?? {}) });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  const startedAt = Date.now();
  let auditId: string | null = null;
  let sql: any = null;

  try {
    if (action === "vacuum_table") {
      const table = String(body?.table || "");
      if (!SAFE_NAME.test(table)) return json({ error: "invalid_table_name" }, 400);

      auditId = await startAudit(supabase, "vacuum_table", correlationId, guard.userId, { table });

      // 1) Checagem de GRANTs para o role authenticated
      const grants = await checkGrants(supabase, [table]);
      if (!grants.ok) {
        log("warn", "missing_grants", { table, missing: grants.missing_grants });
        await finishAudit(supabase, auditId, startedAt, "forbidden", { grants }, "missing_grants");
        return json({
          error: "missing_grants",
          message: "Permissões do Data API insuficientes para a tabela alvo. Aplique o SQL sugerido via migração.",
          details: grants.missing_grants,
          fix_sql: grants.fix_sql,
        }, 403);
      }

      // 2) Verifica tabela
      sql = await getSql();
      if (!(await tableExists(sql, table))) {
        await finishAudit(supabase, auditId, startedAt, "failed", {}, "table_not_found");
        return json({ error: "table_not_found" }, 404);
      }

      // 3) Atualiza progresso (UI em tempo real)
      if (body?.run_id && typeof body.run_id === "string") {
        await supabase.rpc("noop").catch(() => undefined); // no-op safe-call
        const { data: currentRun } = await supabase
          .from("database_maintenance_runs")
          .select("report_json")
          .eq("id", body.run_id)
          .maybeSingle();
        const reportJson = (currentRun?.report_json as any) ?? {};
        const progressLog: any[] = Array.isArray(reportJson.progress_log) ? reportJson.progress_log : [];
        progressLog.push({
          ts: new Date().toISOString(),
          level: "info",
          msg: `VACUUM (ANALYZE) iniciado em public.${table}`,
          correlationId,
        });
        await supabase
          .from("database_maintenance_runs")
          .update({ report_json: { ...reportJson, progress_log: progressLog.slice(-200) } })
          .eq("id", body.run_id);
      }

      log("info", "vacuum_started", { table });
      const t0 = Date.now();
      await sql.unsafe(`VACUUM (ANALYZE) public."${table}"`);
      const duration = Date.now() - t0;
      log("info", "vacuum_completed", { table, duration_ms: duration });

      // Append finish log
      if (body?.run_id && typeof body.run_id === "string") {
        const { data: currentRun } = await supabase
          .from("database_maintenance_runs")
          .select("report_json")
          .eq("id", body.run_id)
          .maybeSingle();
        const reportJson = (currentRun?.report_json as any) ?? {};
        const progressLog: any[] = Array.isArray(reportJson.progress_log) ? reportJson.progress_log : [];
        progressLog.push({
          ts: new Date().toISOString(),
          level: "info",
          msg: `VACUUM (ANALYZE) concluído em public.${table} em ${duration}ms`,
          correlationId,
        });
        await supabase
          .from("database_maintenance_runs")
          .update({ report_json: { ...reportJson, progress_log: progressLog.slice(-200) } })
          .eq("id", body.run_id);
      }

      await finishAudit(supabase, auditId, startedAt, "succeeded", { table, duration_ms: duration });
      return json({ ok: true, table, duration_ms: duration });
    }

    if (action === "create_index") {
      const recommendationId = String(body?.recommendation_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(recommendationId)) return json({ error: "invalid_recommendation_id" }, 400);

      auditId = await startAudit(supabase, "create_index", correlationId, guard.userId, { recommendation_id: recommendationId });

      const { data: rec, error: recErr } = await supabase
        .from("database_index_recommendations")
        .select("*")
        .eq("id", recommendationId)
        .maybeSingle();
      if (recErr || !rec) {
        await finishAudit(supabase, auditId, startedAt, "failed", {}, "recommendation_not_found");
        return json({ error: "recommendation_not_found" }, 404);
      }
      if (rec.status === "created") {
        await finishAudit(supabase, auditId, startedAt, "failed", {}, "already_created");
        return json({ error: "already_created" }, 409);
      }
      if (rec.status === "rejected" || rec.status === "archived") {
        await finishAudit(supabase, auditId, startedAt, "failed", {}, "recommendation_not_actionable");
        return json({ error: "recommendation_not_actionable" }, 409);
      }

      const table = String(rec.table_name);
      const columns: string[] = Array.isArray(rec.columns) ? rec.columns : [];
      if (!SAFE_NAME.test(table)) return json({ error: "invalid_table_name" }, 400);
      if (!columns.length || !columns.every(c => SAFE_NAME.test(c))) return json({ error: "invalid_columns" }, 400);

      // Checagem de GRANTs
      const grants = await checkGrants(supabase, [table]);
      if (!grants.ok) {
        log("warn", "missing_grants", { table, missing: grants.missing_grants });
        await finishAudit(supabase, auditId, startedAt, "forbidden", { grants }, "missing_grants");
        return json({
          error: "missing_grants",
          message: "Permissões do Data API insuficientes para a tabela alvo. Aplique o SQL sugerido via migração.",
          details: grants.missing_grants,
          fix_sql: grants.fix_sql,
        }, 403);
      }

      sql = await getSql();
      if (!(await tableExists(sql, table))) {
        await finishAudit(supabase, auditId, startedAt, "failed", {}, "table_not_found");
        return json({ error: "table_not_found" }, 404);
      }
      if (!(await columnsExist(sql, table, columns))) {
        await finishAudit(supabase, auditId, startedAt, "failed", {}, "columns_not_found");
        return json({ error: "columns_not_found" }, 404);
      }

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
        await finishAudit(supabase, auditId, startedAt, "succeeded", { skipped: true, existing: similar });
        return json({ ok: false, reason: "similar_index_exists", existing: similar }, 200);
      }

      const indexName = `ix_dbmaint_${table.slice(0, 20)}_${columns.join("_").slice(0, 24)}_${recommendationId.slice(0, 8)}`.toLowerCase();
      if (!SAFE_NAME.test(indexName)) {
        await finishAudit(supabase, auditId, startedAt, "failed", {}, "invalid_generated_index_name");
        return json({ error: "invalid_generated_index_name" }, 500);
      }
      const cmd = `CREATE INDEX CONCURRENTLY IF NOT EXISTS "${indexName}" ON public."${table}" (${columns.map(c => `"${c}"`).join(", ")})`;
      if (FORBIDDEN.test(cmd.replace(/create\s+index/i, ""))) {
        await finishAudit(supabase, auditId, startedAt, "failed", {}, "forbidden_command");
        return json({ error: "forbidden_command" }, 400);
      }
      log("info", "create_index_started", { table, columns, indexName });
      const t0 = Date.now();
      await sql.unsafe(cmd);
      const duration = Date.now() - t0;
      log("info", "create_index_completed", { indexName, duration_ms: duration });

      await supabase
        .from("database_index_recommendations")
        .update({
          status: "created",
          created_index_name: indexName,
          reviewed_by: guard.userId,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", recommendationId);

      await finishAudit(supabase, auditId, startedAt, "succeeded", { index_name: indexName, duration_ms: duration });
      return json({ ok: true, index_name: indexName, duration_ms: duration });
    }

    return json({ error: "unknown_action" }, 400);
  } catch (e: any) {
    log("error", "unhandled_exception", { error: e?.message, stack: e?.stack });
    await finishAudit(supabase, auditId, startedAt, "failed", {}, e?.message ?? String(e));
    return json({ error: e?.message ?? String(e) }, 500);
  } finally {
    if (sql) { try { await sql.end({ timeout: 1 }); } catch (_) {} }
  }
});
