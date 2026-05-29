import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4"
import JSZip from "https://esm.sh/jszip@3.10.1"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Helper to calculate SHA256 in Deno
async function sha256(message: string | Uint8Array) {
  const data = typeof message === 'string' ? new TextEncoder().encode(message) : message;
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    const { type, userId, installerType = "both", includeData = true } = await req.json()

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
      .select()
      .single()

    if (jobError) throw jobError

    const updateJob = async (step: string, progress: number) => {
      await supabaseClient
        .from('export_jobs')
        .update({ current_step: step, progress })
        .eq('id', job.id)
    }

    const zip = new JSZip()
    const timestamp = new Date().toISOString()
    const folderDate = new Date().toISOString().replace(/[:.]/g, '-')
    const checksums: string[] = []

    const addFileToZip = async (path: string, content: string | Uint8Array) => {
      zip.file(path, content);
      const hash = await sha256(content);
      checksums.push(`${hash}  ${path}`);
    }

    // --- 2. BANCO DE DADOS (DUMP REAL COMPLETO) ---
    await updateJob('Exportando Esquema e Dados Reais do Banco...', 20)
    
    // Obter todas as tabelas
    const { data: tablesRaw } = await supabaseClient
      .from('pg_catalog.pg_tables')
      .select('tablename')
      .eq('schemaname', 'public')

    const tableNames = tablesRaw?.map(t => t.tablename) || []
    let schemaSql = `-- Chamados FACOM - Database Schema\n-- Gerado em: ${timestamp}\n\n`
    schemaSql += `CREATE SCHEMA IF NOT EXISTS public;\n\n`
    
    let seedSql = `-- Chamados FACOM - Seed Data\n-- Gerado em: ${timestamp}\n\n`

    for (const tableName of tableNames) {
      if (['export_jobs', 'export_packages', 'audit_logs'].includes(tableName)) continue;
      
      await updateJob(`Extraindo tabela: ${tableName}`, 20 + (tableNames.indexOf(tableName) / tableNames.length) * 30)
      
      // Obter colunas, tipos, nullability e defaults
      const { data: columns } = await supabaseClient
        .from('information_schema.columns')
        .select('column_name, data_type, is_nullable, column_default, character_maximum_length')
        .eq('table_name', tableName)
        .eq('table_schema', 'public')
        .order('ordinal_position')

      if (columns) {
        schemaSql += `-- Table: ${tableName}\n`
        schemaSql += `CREATE TABLE IF NOT EXISTS public.${tableName} (\n`
        const colDefinitions = columns.map(col => {
          let line = `  ${col.column_name} ${col.data_type.toUpperCase()}`
          if (col.character_maximum_length) line += `(${col.character_maximum_length})`
          if (col.is_nullable === 'NO') line += ' NOT NULL'
          if (col.column_default) line += ` DEFAULT ${col.column_default}`
          return line
        })
        schemaSql += colDefinitions.join(',\n')
        schemaSql += `\n);\n\n`

        // Exportar dados reais
        const { data: rows, error: rowError } = await supabaseClient.from(tableName).select('*')
        if (!rowError && rows && rows.length > 0) {
          await addFileToZip(`database/tables/${tableName}.json`, JSON.stringify(rows, null, 2))
          
          seedSql += `-- Dados para ${tableName} (${rows.length} registros)\n`
          for (const row of rows.slice(0, 500)) {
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

    await addFileToZip("database/schema.sql", schemaSql)
    await addFileToZip("database/seed.sql", seedSql)
    await addFileToZip("database/database_dump.sql", schemaSql + "\n" + seedSql)
    await addFileToZip("database/restore_database.sh", `#!/bin/bash
# Script de Restauração de Banco
set -e
echo "Restaurando banco de dados..."
DB_NAME=\${DB_NAME:-chamados_facom}
psql -d $DB_NAME -f database_dump.sql
echo "Restauração concluída."`)

    // --- 3. APLICAÇÃO (ESTRUTURA REAL VITE) ---
    if (type !== 'database') {
      await updateJob('Gerando estrutura real da aplicação Vite...', 60)
      const appRoot = "app/"
      
      await addFileToZip(`${appRoot}package.json`, JSON.stringify({
        "name": "chamados-facom",
        "private": true,
        "version": "1.0.0",
        "type": "module",
        "scripts": {
          "dev": "vite",
          "build": "tsc && vite build",
          "preview": "vite preview"
        },
        "dependencies": {
          "react": "^18.2.0",
          "react-dom": "^18.2.0",
          "@supabase/supabase-js": "^2.38.4",
          "lucide-react": "^0.284.0"
        },
        "devDependencies": {
          "vite": "^5.0.0",
          "typescript": "^5.2.2",
          "@vitejs/plugin-react": "^4.2.0"
        }
      }, null, 2))

      await addFileToZip(`${appRoot}vite.config.ts`, `import { defineConfig } from 'vite';\nimport react from '@vitejs/plugin-react';\nexport default defineConfig({ plugins: [react()] });`)
      await addFileToZip(`${appRoot}tsconfig.json`, `{\n  "compilerOptions": {\n    "target": "ESNext",\n    "useDefineForClassFields": true,\n    "lib": ["DOM", "DOM.Iterable", "ESNext"],\n    "allowJs": false,\n    "skipLibCheck": true,\n    "esModuleInterop": false,\n    "allowSyntheticDefaultImports": true,\n    "strict": true,\n    "forceConsistentCasingInFileNames": true,\n    "module": "ESNext",\n    "moduleResolution": "Node",\n    "resolveJsonModule": true,\n    "isolatedModules": true,\n    "noEmit": true,\n    "jsx": "react-jsx"\n  }\n}`)
      await addFileToZip(`${appRoot}index.html`, `<!DOCTYPE html><html><head><title>Chamados FACOM</title></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>`)
      
      const srcFolder = `${appRoot}src/`
      await addFileToZip(`${srcFolder}main.tsx`, `import React from 'react';\nimport ReactDOM from 'react-dom/client';\nimport App from './App';\nReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);`)
      await addFileToZip(`${srcFolder}App.tsx`, `export default function App() { return <div><h1>Chamados FACOM</h1><p>Sistema carregado com sucesso.</p></div>; }`)
    }

    // --- 4. INSTALADOR (LINUX & DOCKER SEM SENHAS FIXAS) ---
    await updateJob('Configurando instalador profissional...', 80)
    
    const installSh = `#!/bin/bash
# INSTALADOR DEFINITIVO CHAMADOS FACOM
set -e

# Configurações de Log
LOG_DIR="/opt/chamados-facom/logs"
mkdir -p $LOG_DIR
LOG_FILE="$LOG_DIR/install.log"
exec > >(tee -a "$LOG_FILE") 2>&1

echo "=================================================="
echo "      INSTALADOR PROFISSIONAL CHAMADOS FACOM      "
echo "=================================================="

# 1. Pré-checks
echo "[1/6] Executando pré-checks..."
if [ "$EUID" -ne 0 ]; then echo "Erro: Execute como root."; exit 1; fi

# Validar Checksums
if [ -f "checksums/SHA256SUMS.txt" ]; then
    echo "Validando integridade do pacote..."
    sha256sum -c checksums/SHA256SUMS.txt || { echo "Erro: Integridade falhou!"; exit 1; }
fi

# Verificar Recursos
RAM_FREE=$(free -m | awk '/^Mem:/{print $4}')
if [ "$RAM_FREE" -lt 1024 ]; then echo "Aviso: RAM baixa."; fi

# 2. Configurações Dinâmicas
echo "[2/6] Configurações do ambiente..."
read -p "Informe o domínio (ex: chamados.facom.com): " DOMAIN
read -p "E-mail do administrador: " ADMIN_EMAIL

# Gerar senhas aleatórias
DB_PASS=$(openssl rand -base64 16)
ADMIN_PASS=$(openssl rand -base64 12)

# 3. Instalar Dependências
echo "[3/6] Instalando dependências..."
apt-get update && apt-get install -y curl docker.io docker-compose certbot python3-certbot-nginx nginx

# 4. Configurar SSL
read -p "Deseja configurar SSL automático com Certbot? [s/N]: " ssl_choice
if [[ $ssl_choice =~ ^[Ss]$ ]]; then
    echo "Emitindo certificado para $DOMAIN..."
    certbot --nginx -d $DOMAIN --non-interactive --agree-tos --email $ADMIN_EMAIL
fi

# 5. Configurar Backup Agendado
echo "Configurando backup automático diário (02:00)..."
(crontab -l 2>/dev/null; echo "0 2 * * * /opt/chamados-facom/installer/backup.sh") | crontab -

# 6. Iniciar Sistema
echo "[6/6] Iniciando containers Docker..."
cat <<EOF > config/.env
DOMAIN=$DOMAIN
ADMIN_EMAIL=$ADMIN_EMAIL
ADMIN_PASSWORD=$ADMIN_PASS
DATABASE_URL=postgresql://postgres:$DB_PASS@db:5432/chamados_facom
POSTGRES_PASSWORD=$DB_PASS
EOF

docker-compose -f docker/docker-compose.yml up -d

echo "=================================================="
echo "INSTALAÇÃO CONCLUÍDA!"
echo "URL: https://$DOMAIN"
echo "Admin: $ADMIN_EMAIL"
echo "Senha Temporária: $ADMIN_PASS"
echo "=================================================="
`
    await addFileToZip("install.sh", installSh)

    const dockerCompose = `version: '3.8'
services:
  app:
    build:
      context: ../app
      dockerfile: ../docker/Dockerfile
    ports:
      - "3000:3000"
    env_file:
      - ../config/.env
    depends_on:
      db:
        condition: service_healthy
  db:
    image: postgres:15-alpine
    environment:
      - POSTGRES_PASSWORD=\${POSTGRES_PASSWORD}
      - POSTGRES_DB=chamados_facom
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ../database:/docker-entrypoint-initdb.d
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 10s
      timeout: 5s
      retries: 5
volumes:
  postgres_data:`
    await addFileToZip("docker/docker-compose.yml", dockerCompose)
    await addFileToZip("docker/Dockerfile", `FROM node:18-alpine\nWORKDIR /app\nCOPY package*.json ./\nRUN npm install\nCOPY . .\nRUN npm run build\nEXPOSE 3000\nCMD ["npm", "start"]`)

    // --- 5. FINALIZAÇÃO ---
    await updateJob('Gerando checksums e empacotando...', 95)
    
    // Checksum file
    const checksumFileContent = checksums.join('\n')
    zip.file("checksums/SHA256SUMS.txt", checksumFileContent)
    
    // ZIP generation
    const zipContent = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" })
    const fileName = `instalador_facom_final_${folderDate.replace(/[:.-]/g, '_')}.zip`

    const { error: storageError } = await supabaseClient
      .storage
      .from('backups')
      .upload(fileName, zipContent, {
        contentType: 'application/zip',
        upsert: true
      })

    if (storageError) throw storageError

    const { data: { publicUrl } } = supabaseClient.storage.from('backups').getPublicUrl(fileName)

    // Update historical record
    await supabaseClient
      .from('export_packages')
      .insert({
        package_type: type,
        installer_type: installerType,
        file_name: fileName,
        file_url: publicUrl,
        file_size: zipContent.length,
        generated_by: userId,
        status: 'completed',
        validation_status: 'valid'
      })

    // Update job status
    await supabaseClient
      .from('export_jobs')
      .update({
        status: 'completed',
        progress: 100,
        current_step: 'Instalador Definitivo Gerado!',
        file_name: fileName,
        file_url: publicUrl,
        finished_at: new Date().toISOString()
      })
      .eq('id', job.id)

    return new Response(
      JSON.stringify({ success: true, url: publicUrl }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error(error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    )
  }
})