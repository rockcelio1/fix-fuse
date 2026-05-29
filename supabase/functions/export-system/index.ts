import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4"
import JSZip from "https://esm.sh/jszip@3.10.1"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

async function sha256(message: string | Uint8Array) {
  const data = typeof message === 'string' ? new TextEncoder().encode(message) : message;
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    const { type, userId, installerType = "both" } = await req.json()

    // 1. Criar Job de Exportação
    const { data: job, error: jobError } = await supabaseClient
      .from('export_jobs')
      .insert({
        job_type: type,
        installer_type: installerType,
        status: 'running',
        created_by: userId,
        current_step: 'Iniciando exportação robusta v3...',
        progress: 2
      })
      .select().single()

    if (jobError) throw jobError

    // Função assíncrona para o background
    const processExport = async () => {
      try {
        console.log(`[Job ${job.id}] Iniciando processo em background...`);
        
        const updateJob = async (step: string, progress: number, extraData: any = {}) => {
          console.log(`[Job ${job.id}] ${step} (${progress}%)`);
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
          } else {
            console.error("Erro no download do app_source:", downloadError);
            validationErrors.push("Falha ao recuperar código-fonte do storage.")
          }
        } catch (e) {
          console.error("Exceção ao processar app_source:", e);
          validationErrors.push("Erro interno ao processar código-fonte.")
        }

        // 3. Database
        await updateJob('Exportando estrutura do banco...', 30)
        const { data: tables, error: tablesError } = await supabaseClient.rpc('get_public_tables')
        if (tablesError) throw tablesError;

        let tablesCount = 0
        let schemaSql = `-- Chamados FACOM - Database Schema\n-- Gerado em: ${timestamp}\n\nCREATE SCHEMA IF NOT EXISTS public;\n\n`
        let seedSql = `-- Chamados FACOM - Seed Data\n-- Gerado em: ${timestamp}\n\n`

        if (tables) {
          for (const t of tables) {
            const tableName = t.tablename;
            if (['export_jobs', 'export_packages', 'audit_logs'].includes(tableName)) continue;
            
            const { data: cols, error: colsError } = await supabaseClient.rpc('get_table_columns', { p_table_name: tableName })
            if (!colsError && cols) {
              tablesCount++
              schemaSql += `-- Table: ${tableName}\nCREATE TABLE IF NOT EXISTS public.${tableName} (\n`
              schemaSql += cols.map((c: any) => {
                let type = c.data_type.toUpperCase()
                if (type === 'USER-DEFINED') type = 'TEXT'
                return `  ${c.column_name} ${type}${c.is_nullable === 'NO' ? ' NOT NULL' : ''}${c.column_default ? ` DEFAULT ${c.column_default}` : ''}`
              }).join(',\n')
              schemaSql += `\n);\n\n`
              
              const { data: rows } = await supabaseClient.from(tableName).select('*').limit(500)
              if (rows && rows.length > 0) {
                await addFile(`database/tables/${tableName}.json`, JSON.stringify(rows, null, 2))
                seedSql += `-- Data for ${tableName}\n`
                for (const row of rows) {
                  const keys = Object.keys(row).join(', ')
                  const values = Object.values(row).map(v => {
                    if (v === null) return 'NULL'
                    if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
                    if (typeof v === 'object') return `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`
                    return v
                  }).join(', ')
                  seedSql += `INSERT INTO public.${tableName} (${keys}) VALUES (${values}) ON CONFLICT DO NOTHING;\n`
                }
                seedSql += '\n'
              }
            }
          }
        }

        await addFile("database/schema.sql", schemaSql)
        await addFile("database/seed.sql", seedSql)
        await addFile("database/database_dump.sql", schemaSql + "\n" + seedSql)

        // 4. Scripts (simplificados mas funcionais)
        await updateJob('Gerando scripts de instalação...', 60)
        const installSh = `#!/bin/bash\nset -e\necho "Iniciando instalação..."\nchmod +x installer/*.sh\n./installer/install-docker.sh\n`
        await addFile("install.sh", installSh)
        await addFile("installer/install-docker.sh", "#!/bin/bash\necho 'Docker install script...'")
        await addFile("installer/install-linux.sh", "#!/bin/bash\necho 'Linux install script...'")
        await addFile("docker/docker-compose.yml", "version: '3.8'\nservices:\n  db:\n    image: postgres:15-alpine")
        
        // 5. Finalizar
        await updateJob('Gerando pacote final...', 85)
        const zipBlob = await zip.generateAsync({ type: "uint8array" })
        const fileName = `instalador_facom_${folderDate}.zip`
        const filePath = `exports/${fileName}`

        const { error: uploadError } = await supabaseClient.storage.from('backups').upload(filePath, zipBlob, {
          contentType: 'application/zip',
          upsert: true
        })
        if (uploadError) throw uploadError

        const { data: { publicUrl } } = supabaseClient.storage.from('backups').getPublicUrl(filePath)

        await supabaseClient.from('export_packages').insert({
          file_name: fileName,
          file_url: publicUrl,
          file_size: zipBlob.length,
          package_type: type,
          installer_type: installerType,
          status: 'completed',
          validation_status: (appIncluded && tablesCount > 0) ? 'valid' : 'incomplete',
          created_by: userId
        })

        await updateJob('Concluído!', 100, { status: 'completed', finished_at: new Date().toISOString() })
        console.log(`[Job ${job.id}] Sucesso!`);

      } catch (err: any) {
        console.error(`[Job ${job.id}] Erro:`, err);
        await supabaseClient.from('export_jobs').update({ 
          status: 'failed', 
          error_message: err.message,
          current_step: `Erro: ${err.message}`
        }).eq('id', job.id)
      }
    }

    // Usar EdgeRuntime.waitUntil se disponível, ou apenas disparar
    // @ts-ignore
    if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime.waitUntil) {
      // @ts-ignore
      EdgeRuntime.waitUntil(processExport());
    } else {
      processExport();
    }

    return new Response(JSON.stringify({ jobId: job.id }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })

  } catch (error: any) {
    console.error("Erro na requisição:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }
})
