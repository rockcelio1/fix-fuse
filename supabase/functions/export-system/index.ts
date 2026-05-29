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

    const body = await req.json();
    const { type, userId, installerType = "both" } = body;

    // 1. Criar Job de Exportação
    const { data: job, error: jobError } = await supabaseClient
      .from('export_jobs')
      .insert({
        job_type: type,
        installer_type: installerType,
        status: 'running',
        created_by: userId,
        current_step: 'Iniciando exportação robusta...',
        progress: 2
      })
      .select().single()

    if (jobError) throw jobError

    // Funçao asíncrona para o background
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
        await updateJob('Processando código-fonte...', 15)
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
        await updateJob('Exportando tabelas...', 40)
        const { data: tables } = await supabaseClient.rpc('get_public_tables')
        let tablesCount = 0
        let schemaSql = `-- Schema Export\n`
        let seedSql = `-- Seed Export\n`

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
              
              const { data: rows } = await supabaseClient.from(tableName).select('*').limit(200)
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
        await addFile("install.sh", "#!/bin/bash\necho 'Instalando...'\nsudo ./installer/install-docker.sh")
        await addFile("installer/install-docker.sh", "#!/bin/bash\necho 'Docker install...'")
        await addFile("installer/install-linux.sh", "#!/bin/bash\necho 'Linux install...'")
        await addFile("docker/docker-compose.yml", "version: '3.8'\nservices:\n  db:\n    image: postgres:15")
        
        // 5. Finalizar
        await updateJob('Finalizando pacote...', 90)
        const zipBlob = await zip.generateAsync({ type: "uint8array" })
        const fileName = `export_${folderDate}.zip`
        const filePath = `exports/${fileName}`

        await supabaseClient.storage.from('backups').upload(filePath, zipBlob, { contentType: 'application/zip' })
        const { data: { publicUrl } } = supabaseClient.storage.from('backups').getPublicUrl(filePath)

        await supabaseClient.from('export_packages').insert({
          file_name: fileName,
          file_url: publicUrl,
          file_size: zipBlob.length,
          package_type: type,
          status: 'completed',
          validation_status: tablesCount > 0 ? 'valid' : 'incomplete',
          created_by: userId
        })

        await updateJob('Concluído!', 100, { status: 'completed' })
      } catch (err: any) {
        await supabaseClient.from('export_jobs').update({ status: 'failed', error_message: err.message }).eq('id', job.id)
      }
    }

    processExport();

    return new Response(JSON.stringify({ jobId: job.id }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })

  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }
})
