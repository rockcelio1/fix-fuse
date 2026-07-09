import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4"
import JSZip from "https://esm.sh/jszip@3.10.1"
import { enforceRateLimit } from "../_shared/rate-limit.ts"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-correlation-id',
}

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
  if (userErr || !userData?.user) {
    return { ok: false, status: 401, error: "Token inválido." }
  }

  const userId = userData.user.id
  const { data: roles } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)

  const roleSet = new Set((roles ?? []).map((r: any) => r.role))
  const isAdmin = roleSet.has("administrador")
  const isStaff = isAdmin || roleSet.has("coordenador") || roleSet.has("tecnico")

  if (opts.requireAdmin && !isAdmin) {
    return { ok: false, status: 403, error: "Acesso restrito a administradores." }
  }
  if (opts.requireStaff && !isStaff) {
    return { ok: false, status: 403, error: "Acesso restrito à equipe técnica." }
  }

  return { ok: true, userId, isAdmin, isStaff }
}

async function sha256(message: string | Uint8Array) {
  const data = typeof message === 'string' ? new TextEncoder().encode(message) : message;
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

const ALLOWED_JOB_TYPES = new Set(['full_backup', 'database', 'app_only'])
const ALLOWED_INSTALLER_TYPES = new Set(['docker', 'native', 'both'])

function normalizeJobType(rawType: string, rawAction: string): string | null {
  const t = rawType.toLowerCase()
  if (t === 'full' || t === 'full_backup') return 'full_backup'
  if (t === 'database' || t === 'db') return 'database'
  if (t === 'app' || t === 'app_only') return 'app_only'
  if (rawAction === 'export_full' || rawAction === 'full_backup') return 'full_backup'
  if (rawAction === 'export_database') return 'database'
  return null
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })

  const correlationId = req.headers.get('x-correlation-id') ?? (globalThis.crypto?.randomUUID?.() ?? `cid-${Date.now()}`)
  const log = (level: 'info' | 'warn' | 'error', msg: string, extra: Record<string, unknown> = {}) => {
    const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log
    try { fn(JSON.stringify({ fn: 'export-system', correlationId, level, msg, ...extra })) } catch { /* noop */ }
  }
  const respHeaders = { ...corsHeaders, 'Content-Type': 'application/json', 'x-correlation-id': correlationId }

  // Audit log helpers (use service-role client)
  const auditClient = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  )
  const startedAt = Date.now()
  let auditId: string | null = null
  const startAudit = async (operation: string, userId: string, params: Record<string, unknown>) => {
    const { data } = await auditClient
      .from('maintenance_audit_log')
      .insert({ operation, correlation_id: correlationId, initiated_by: userId, params, status: 'started' })
      .select('id').single()
    auditId = data?.id ?? null
  }
  const finishAudit = async (
    status: 'succeeded' | 'failed' | 'forbidden',
    result: Record<string, unknown>,
    errorMessage?: string | null,
  ) => {
    if (!auditId) return
    await auditClient.from('maintenance_audit_log').update({
      status, result, error_message: errorMessage ?? null,
      finished_at: new Date().toISOString(), duration_ms: Date.now() - startedAt,
    }).eq('id', auditId)
  }


  try {
    const guard = await requireAuth(req, { requireAdmin: true });
    if (!guard.ok) {
      log('warn', 'auth_failed', { status: guard.status })
      return new Response(JSON.stringify({ error: guard.error, correlationId }), {
        status: guard.status, headers: respHeaders
      });
    }

    // SEC-007: rate limit — export é operação cara. 5/min por admin.
    const rl = await enforceRateLimit(req, {
      bucket: "export-system",
      userId: guard.userId,
      limit: 5,
      windowSeconds: 60,
      supabase: auditClient,
      corsHeaders: respHeaders,
    });
    if (!rl.ok) {
      log('warn', 'rate_limited', { userId: guard.userId })
      return rl.response;
    }


    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    const parsedBody = await req.json().catch(() => ({}))
    const body = parsedBody && typeof parsedBody === 'object' ? parsedBody : {}
    const rawType = typeof body.type === 'string' ? body.type.trim() : ''
    const rawAction = typeof body.action === 'string' ? body.action.trim() : ''
    const jobType = normalizeJobType(rawType, rawAction)
    const installerTypeRaw = typeof body.installerType === 'string' ? body.installerType.trim() : ''
    const installerType = ALLOWED_INSTALLER_TYPES.has(installerTypeRaw) ? installerTypeRaw : 'both'

    log('info', 'request_received', {
      userId: guard.userId, rawType, rawAction,
      resolvedJobType: jobType, installerType, bodyKeys: Object.keys(body),
    })

    await startAudit(
      jobType === 'database' ? 'export_database' : 'export_full',
      guard.userId,
      { rawType, rawAction, installerType, resolvedJobType: jobType },
    )

    if (!jobType || !ALLOWED_JOB_TYPES.has(jobType)) {
      log('warn', 'invalid_job_type', { rawType, rawAction, resolved: jobType })
      await finishAudit('failed', { received: { type: rawType, action: rawAction } }, 'invalid_job_type')
      return new Response(JSON.stringify({
        error: "Parâmetro obrigatório ausente ou inválido: informe 'type' como 'full' ou 'database'.",
        correlationId,
        received: { type: rawType || null, action: rawAction || null },
      }), { status: 400, headers: respHeaders })
    }

    // Always derive userId from verified JWT, never trust the body
    const userId = guard.userId

    const { data: job, error: jobError } = await supabaseClient
      .from('export_jobs')
      .insert({
        job_type: jobType,
        installer_type: installerType,
        status: 'running',
        created_by: userId,
        current_step: 'Iniciando exportação robusta v4...',
        progress: 2
      })
      .select().single()

    if (jobError) {
      log('error', 'export_jobs_insert_failed', { error: jobError.message, jobType, installerType })
      await finishAudit('failed', { jobType, installerType }, jobError.message)
      throw jobError
    }
    log('info', 'job_created', { jobId: job.id, jobType, installerType })
    // Marca auditoria como sucesso ao agendar — o resultado final do job é rastreado em export_jobs
    await finishAudit('succeeded', { jobId: job.id, jobType, installerType, scheduled: true })


    const processExport = async () => {
      try {
        const updateJob = async (step: string, progress: number, extraData: any = {}) => {
          await supabaseClient.from('export_jobs').update({ current_step: step, progress, ...extraData }).eq('id', job.id)
        }

        const zip = new JSZip()
        const timestamp = new Date().toISOString()
        const folderDate = new Date().toISOString().replace(/[:.]/g, '-')
        const checksums: string[] = []
        const validationErrors: string[] = []

        const addFile = async (path: string, content: string | Uint8Array) => {
          zip.file(path, content);
          const hash = await sha256(content);
          checksums.push(`${hash}  ${path}`);
        }

        // 2. App Source
        await updateJob('Recuperando código-fonte...', 10)
        let appIncluded = false
        try {
          const { data: appZipBlob, error: downloadError } = await supabaseClient.storage.from('backups').download('system/app_source.zip')
          if (!downloadError && appZipBlob) {
            const appZipData = await appZipBlob.arrayBuffer()
            const appZip = await JSZip.loadAsync(appZipData)
            for (const fileName of Object.keys(appZip.files)) {
              if (!appZip.files[fileName].dir) {
                const content = await appZip.files[fileName].async('uint8array')
                await addFile(`app/${fileName}`, content)
              }
            }
            appIncluded = true
          }
        } catch (e) {
          validationErrors.push("App source não incluído.")
        }

        // 3. Database
        await updateJob('Exportando banco...', 40)
        const { data: tables } = await supabaseClient.rpc('get_public_tables')
        let tablesCount = 0
        let schemaSql = `-- Schema\n`
        let seedSql = `-- Seed\n`

        if (tables) {
          for (const t of tables) {
            const tableName = t.tablename;
            if (['export_jobs', 'export_packages'].includes(tableName)) continue;
            const { data: cols } = await supabaseClient.rpc('get_table_columns', { p_table_name: tableName })
            if (cols) {
              tablesCount++
              schemaSql += `CREATE TABLE IF NOT EXISTS public.${tableName} (\n`
              schemaSql += cols.map((c: any) => `  ${c.column_name} ${c.data_type}`).join(',\n')
              schemaSql += `\n);\n\n`
              const { data: rows } = await supabaseClient.from(tableName).select('*').limit(300)
              if (rows) {
                await addFile(`database/tables/${tableName}.json`, JSON.stringify(rows))
                for (const row of rows) {
                  seedSql += `INSERT INTO public.${tableName} VALUES (${Object.values(row).map(v => v === null ? 'NULL' : `'${v}'`).join(',')});\n`
                }
              }
            }
          }
        }
        await addFile("database/schema.sql", schemaSql)
        await addFile("database/seed.sql", seedSql)

        // 4. Scripts
        await updateJob('Gerando scripts...', 70)
        await addFile("install.sh", "#!/bin/bash\necho 'Instalando...'\nchmod +x installer/*.sh\n./installer/install-docker.sh")
        await addFile("installer/install-docker.sh", "#!/bin/bash\necho 'Docker install...'")

        // 5. Finalizar
        await updateJob('Subindo pacote...', 90)
        const zipBlob = await zip.generateAsync({ type: "uint8array" })
        const fileName = `export_facom_${folderDate}.zip`
        const filePath = `exports/${fileName}`

        const { error: uploadErr } = await supabaseClient.storage.from('backups').upload(filePath, zipBlob, { contentType: 'application/zip' })
        if (uploadErr) throw uploadErr;

        const { data: { publicUrl } } = supabaseClient.storage.from('backups').getPublicUrl(filePath)

        const { error: pkgErr } = await supabaseClient.from('export_packages').insert({
          file_name: fileName,
          file_url: publicUrl,
          file_path: filePath,
          file_size: zipBlob.length,
          package_type: jobType,
          installer_type: installerType,
          status: 'completed',
          validation_status: (appIncluded && tablesCount > 0) ? 'valid' : 'incomplete',
          generated_by: userId
        })
        if (pkgErr) throw pkgErr;

        await updateJob('Concluído!', 100, { status: 'completed', finished_at: new Date().toISOString() })
      } catch (err: any) {
        await supabaseClient.from('export_jobs').update({ status: 'failed', error_message: err.message }).eq('id', job.id)
      }
    }

    // @ts-ignore
    if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime.waitUntil) {
      // @ts-ignore
      EdgeRuntime.waitUntil(processExport());
    } else {
      processExport();
    }

    return new Response(JSON.stringify({ success: true, jobId: job.id, correlationId }), {
      headers: respHeaders
    })

  } catch (error: any) {
    log('error', 'unhandled_exception', { error: error?.message, stack: error?.stack })
    await finishAudit('failed', {}, error?.message ?? String(error))
    return new Response(JSON.stringify({
      error: error?.message ?? 'Erro inesperado ao iniciar exportação.',
      correlationId,
    }), {
      status: 500, headers: respHeaders
    })
  }
})
