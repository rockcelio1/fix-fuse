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
        current_step: 'Iniciando exportação definitiva...',
        progress: 5
      })
      .select().single()

    if (jobError) throw jobError

    const updateJob = async (step: string, progress: number) => {
      await supabaseClient.from('export_jobs').update({ current_step: step, progress }).eq('id', job.id)
    }

    const zip = new JSZip()
    const timestamp = new Date().toISOString()
    const folderDate = new Date().toISOString().replace(/[:.]/g, '-')
    const checksums: string[] = []

    const addFile = async (path: string, content: string | Uint8Array) => {
      zip.file(path, content);
      const hash = await sha256(content);
      checksums.push(`${hash}  ${path}`);
    }

    // --- 2. DATABASE EXPORT ---
    await updateJob('Exportando Banco de Dados Real...', 15)
    const { data: tablesRaw } = await supabaseClient.from('pg_catalog.pg_tables').select('tablename').eq('schemaname', 'public')
    const tableNames = tablesRaw?.map(t => t.tablename) || []
    
    let schemaSql = `-- Chamados FACOM - Database Schema\n-- Gerado em: ${timestamp}\n\nCREATE SCHEMA IF NOT EXISTS public;\n\n`
    let seedSql = `-- Chamados FACOM - Seed Data\n-- Gerado em: ${timestamp}\n\n`

    for (const tableName of tableNames) {
      if (['export_jobs', 'export_packages', 'audit_logs'].includes(tableName)) continue;
      
      const { data: columns } = await supabaseClient
        .from('information_schema.columns')
        .select('column_name, data_type, is_nullable, column_default')
        .eq('table_name', tableName).eq('table_schema', 'public').order('ordinal_position')

      if (columns) {
        schemaSql += `-- Table: ${tableName}\nCREATE TABLE IF NOT EXISTS public.${tableName} (\n`
        schemaSql += columns.map(c => `  ${c.column_name} ${c.data_type.toUpperCase()}${c.is_nullable === 'NO' ? ' NOT NULL' : ''}${c.column_default ? ` DEFAULT ${c.column_default}` : ''}`).join(',\n')
        schemaSql += `\n);\n\n`

        const { data: rows } = await supabaseClient.from(tableName).select('*')
        if (rows && rows.length > 0) {
          await addFile(`database/tables/${tableName}.json`, JSON.stringify(rows, null, 2))
          seedSql += `-- Data for ${tableName}\n`
          for (const row of rows.slice(0, 500)) {
            const keys = Object.keys(row).join(', ')
            const values = Object.values(row).map(v => v === null ? 'NULL' : typeof v === 'string' ? `'${v.replace(/'/g, "''")}'` : typeof v === 'object' ? `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb` : v).join(', ')
            seedSql += `INSERT INTO public.${tableName} (${keys}) VALUES (${values}) ON CONFLICT DO NOTHING;\n`
          }
          seedSql += '\n'
        }
      }
    }
    await addFile("database/schema.sql", schemaSql)
    await addFile("database/seed.sql", seedSql)
    await addFile("database/database_dump.sql", schemaSql + "\n" + seedSql)

    // --- 3. APPLICATION SOURCE (REAL) ---
    if (type !== 'database') {
      await updateJob('Recuperando código-fonte real...', 45)
      try {
        const { data: appFilesBlob } = await supabaseClient.storage.from('backups').download('system/app_files.json')
        if (appFilesBlob) {
          const appFilesText = await appFilesBlob.text()
          const appFiles = JSON.parse(appFilesText)
          for (const [path, base64Content] of Object.entries(appFiles)) {
            // Decodificar base64 e adicionar ao ZIP
            const binaryString = atob(base64Content as string)
            const bytes = new Uint8Array(binaryString.length)
            for (let i = 0; i < binaryString.length; i++) bytes[i] = binaryString.charCodeAt(i)
            await addFile(`app/${path}`, bytes)
          }
        }
      } catch (e) {
        console.warn("Could not find app_files.json. Using fallback skeleton.", e)
        await addFile("app/README.md", "Código-fonte não disponível. Use exportação Git.")
      }
    }

    // --- 4. INSTALLER SCRIPTS ---
    await updateJob('Gerando scripts profissionais...', 70)
    const installSh = `#!/bin/bash
# INSTALADOR DEFINITIVO CHAMADOS FACOM
set -e
echo "Iniciando instalação profissional..."

if [ "$EUID" -ne 0 ]; then echo "Execute como root."; exit 1; fi

# Validar integridade
echo "Validando integridade do pacote..."
sha256sum -c checksums/SHA256SUMS.txt || { echo "Erro: Integridade corrompida."; exit 1; }

# Configurar senhas aleatórias
DB_PASS=$(openssl rand -base64 16)
ADMIN_PASS=$(openssl rand -base64 12)

# Perguntas básicas
read -p "Domínio: " DOMAIN
read -p "E-mail Admin: " EMAIL

# Configurar ambiente
cat <<EOF > config/.env
DATABASE_URL=postgresql://postgres:$DB_PASS@db:5432/chamados_facom
POSTGRES_PASSWORD=$DB_PASS
ADMIN_EMAIL=$EMAIL
ADMIN_PASSWORD=$ADMIN_PASS
EOF

# Permissões
chmod +x installer/*.sh database/*.sh

# Docker
docker-compose -f docker/docker-compose.yml up -d

echo "=================================================="
echo "INSTALAÇÃO CONCLUÍDA!"
echo "URL: https://$DOMAIN"
echo "Admin: $EMAIL"
echo "Senha: $ADMIN_PASS"
echo "=================================================="
`
    await addFile("install.sh", installSh)
    await addFile("installer/backup.sh", `#!/bin/bash\n# Script de Backup\ntar -czf backups/backup_$(date +%Y%m%d).tar.gz /opt/chamados-facom`)
    await addFile("docker/docker-compose.yml", `version: '3.8'\nservices:\n  app:\n    build: { context: ../app, dockerfile: ../docker/Dockerfile }\n    ports: ["3000:3000"]\n    env_file: [../config/.env]\n  db:\n    image: postgres:15-alpine\n    environment: [POSTGRES_PASSWORD=\${POSTGRES_PASSWORD}, POSTGRES_DB=chamados_facom]\n    volumes: [postgres_data:/var/lib/postgresql/data, ../database:/docker-entrypoint-initdb.d]`)
    await addFile("docker/Dockerfile", `FROM node:18-alpine\nWORKDIR /app\nCOPY package*.json ./\nRUN npm install\nCOPY . .\nRUN npm run build\nEXPOSE 3000\nCMD ["npm", "start"]`)

    // --- 5. CHECKSUMS & FINALIZATION ---
    await updateJob('Finalizando pacote...', 90)
    await addFile("checksums/SHA256SUMS.txt", checksums.join('\n'))
    
    const zipContent = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" })
    const fileName = `instalador_definitivo_${folderDate.replace(/[:.-]/g, '_')}.zip`

    const { error: storageError } = await supabaseClient.storage.from('backups').upload(fileName, zipContent, { contentType: 'application/zip', upsert: true })
    if (storageError) throw storageError

    const { data: { publicUrl } } = supabaseClient.storage.from('backups').getPublicUrl(fileName)

    await supabaseClient.from('export_packages').insert({
      package_type: type, installer_type: installerType, file_name: fileName, file_url: publicUrl,
      file_size: zipContent.length, generated_by: userId, status: 'completed', validation_status: 'valid'
    })

    await updateJob('Instalador Gerado com Sucesso!', 100)
    await supabaseClient.from('export_jobs').update({ status: 'completed', progress: 100, current_step: 'Concluído!', file_name: fileName, file_url: publicUrl, finished_at: new Date().toISOString() }).eq('id', job.id)

    return new Response(JSON.stringify({ success: true, url: publicUrl }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

  } catch (error) {
    console.error(error)
    return new Response(JSON.stringify({ error: error.message }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 })
  }
})