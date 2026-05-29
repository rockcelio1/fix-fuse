import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4"
import JSZip from "https://esm.sh/jszip@3.10.1"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Helper to calculate SHA256
async function sha256(message: string) {
  const msgUint8 = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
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
        current_step: 'Iniciando exportação avançada...',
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

    const addFile = async (path: string, content: string) => {
      zip.file(path, content);
      const hash = await sha256(content);
      checksums.push(`${hash}  ${path}`);
    }

    // --- 2. BANCO DE DADOS (DUMP REAL) ---
    await updateJob('Processando esquema e dados do banco...', 20)
    const { data: tablesRaw } = await supabaseClient
      .from('pg_catalog.pg_tables')
      .select('tablename')
      .eq('schemaname', 'public')

    const tableNames = tablesRaw?.map(t => t.tablename) || []
    let schemaSql = `-- Chamados FACOM - Database Dump\n-- Generated at: ${timestamp}\n\nCREATE SCHEMA IF NOT EXISTS public;\n\n`
    let seedSql = `-- Chamados FACOM - Seed Data\n-- Generated at: ${timestamp}\n\n`
    
    for (const tableName of tableNames) {
      if (['export_jobs', 'export_packages', 'audit_logs'].includes(tableName)) continue;
      
      const { data: cols } = await supabaseClient
        .from('information_schema.columns')
        .select('column_name, data_type, is_nullable, column_default')
        .eq('table_name', tableName)
        .eq('table_schema', 'public')

      if (cols) {
        schemaSql += `-- Table: ${tableName}\nCREATE TABLE IF NOT EXISTS public.${tableName} (\n`
        schemaSql += cols.map(c => `  ${c.column_name} ${c.data_type.toUpperCase()}${c.is_nullable === 'NO' ? ' NOT NULL' : ''}${c.column_default ? ` DEFAULT ${c.column_default}` : ''}`).join(',\n')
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
    await addFile("database/restore_database.sh", `#!/bin/bash\n# Script de Restauração\npsql -h \${DB_HOST:-localhost} -U \${DB_USER:-postgres} -d \${DB_NAME:-chamados_facom} -f database_dump.sql`)

    // --- 3. SCRIPTS DE INSTALAÇÃO (AVANÇADOS) ---
    await updateJob('Gerando scripts avançados e pré-checks...', 40)
    
    const installSh = `#!/bin/bash
# INSTALADOR AUTOMATIZADO CHAMADOS FACOM
set -e
LOG_FILE="/opt/chamados-facom/logs/install.log"
mkdir -p /opt/chamados-facom/logs
touch $LOG_FILE

log() { echo "[$(date +'%Y-%m-%d %H:%M:%S')] $1" | tee -a $LOG_FILE; }

log "Iniciando verificações de ambiente..."

# 1. Root check
if [ "$EUID" -ne 0 ]; then log "ERRO: Execute como root (sudo)"; exit 1; fi

# 2. Checksum validation
log "Validando integridade do pacote..."
if [ -f "checksums/SHA256SUMS.txt" ]; then
    sha256sum -c checksums/SHA256SUMS.txt || { log "ERRO: Falha de integridade nos arquivos!"; exit 1; }
else
    log "AVISO: Arquivo de checksum não encontrado. Continuando sem validação."
fi

# 3. Resource checks
log "Verificando recursos do sistema..."
DISK_FREE=$(df -BG / | awk 'NR==2 {print $4}' | sed 's/G//')
if [ "$DISK_FREE" -lt 20 ]; then log "ERRO: Espaço insuficiente ($DISK_FREE GB). Mínimo 20GB."; exit 1; fi

RAM_TOTAL=$(free -g | awk '/^Mem:/{print $2}')
if [ "$RAM_TOTAL" -lt 2 ]; then log "AVISO: RAM baixa ($RAM_TOTAL GB). Recomendado 4GB."; fi

# 4. Port checks
check_port() {
  if lsof -Pi :$1 -sTCP:LISTEN -t >/dev/null ; then
    log "Porta $1 ocupada. Informe uma nova ou libere a porta."
    return 1
  fi
  return 0
}

log "Verificando portas padrão (80, 443, 3000)..."
for p in 80 443 3000; do
  until check_port $p; do
    read -p "Porta $p ocupada. Nova porta (ou enter para tentar novamente): " p
    [ -z "$p" ] && p=$p
  done
done

# 5. DNS check
read -p "Informe o domínio (ex: chamados.facom.com): " DOMAIN
SERVER_IP=$(curl -s https://api.ipify.org)
DOMAIN_IP=$(dig +short $DOMAIN | tail -n1)

if [ "$SERVER_IP" != "$DOMAIN_IP" ]; then
    log "AVISO: Domínio $DOMAIN ($DOMAIN_IP) não aponta para este servidor ($SERVER_IP)."
    read -p "Deseja continuar mesmo assim? [s/N]: " cont
    [[ ! $cont =~ ^[Ss]$ ]] && exit 1
fi

log "Ambiente validado com sucesso!"

# Menu de instalação
echo "1) Docker (Recomendado)"
echo "2) Linux Bare Metal"
read -p "Escolha [1-2]: " choice
case $choice in
  1) chmod +x installer/install-docker.sh && ./installer/install-docker.sh "$DOMAIN" ;;
  2) chmod +x installer/install-linux.sh && ./installer/install-linux.sh "$DOMAIN" ;;
esac
`
    await addFile("install.sh", installSh)

    const installDockerSh = `#!/bin/bash
DOMAIN=$1
log() { echo "[$(date +'%Y-%m-%d %H:%M:%S')] $1" >> /opt/chamados-facom/logs/install.log; echo "$1"; }

log "Iniciando instalação Docker para $DOMAIN..."

# Instalar Docker
if ! command -v docker &> /dev/null; then
    log "Instalando Docker Engine..."
    curl -fsSL https://get.docker.com | sh
fi

# Configurar SSL
read -p "Deseja configurar SSL automático (Certbot)? [s/N]: " ssl_choice
if [[ $ssl_choice =~ ^[Ss]$ ]]; then
    log "Instalando Certbot..."
    apt-get update && apt-get install -y certbot python3-certbot-nginx
    certbot --nginx -d $DOMAIN --non-interactive --agree-tos --register-unsafely-without-email
    log "SSL configurado com sucesso."
fi

# Backup automático
read -p "Deseja ativar backup automático diário? [s/N]: " backup_choice
if [[ $backup_choice =~ ^[Ss]$ ]]; then
    (crontab -l 2>/dev/null; echo "0 2 * * * /opt/chamados-facom/installer/backup.sh") | crontab -
    log "Backup agendado para 02:00 diariamente."
fi

log "Finalizando containers..."
docker compose -f docker/docker-compose.yml up -d

log "INSTALAÇÃO CONCLUÍDA: https://$DOMAIN"
`
    await addFile("installer/install-docker.sh", installDockerSh)

    const backupSh = `#!/bin/bash
# SCRIPT DE BACKUP COM RETENÇÃO
BACKUP_DIR="/opt/chamados-facom/backups"
RETENTION_DAYS=30
mkdir -p $BACKUP_DIR

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
FILE_NAME="backup_facom_$TIMESTAMP.zip"

echo "Iniciando backup..."
# Dump DB e Compactação (Simulado para o script de exemplo)
zip -r "$BACKUP_DIR/$FILE_NAME" /opt/chamados-facom/app /opt/chamados-facom/config
sha256sum "$BACKUP_DIR/$FILE_NAME" > "$BACKUP_DIR/$FILE_NAME.sha256"

# Retenção
find $BACKUP_DIR -type f -name "backup_facom_*.zip" -mtime +$RETENTION_DAYS -delete
echo "Backup concluído: $FILE_NAME"
`
    await addFile("installer/backup.sh", backupSh)

    // --- 4. DOCKER & CONFIGS ---
    await updateJob('Configurando arquivos Docker e ambientes...', 70)
    await addFile("docker/docker-compose.yml", `version: '3.8'
services:
  app:
    image: node:18-alpine
    restart: always
    ports: ["3000:3000"]
    environment: [DATABASE_URL=postgresql://postgres:102030@db:5432/chamados_facom]
  db:
    image: postgres:15-alpine
    restart: always
    environment: [POSTGRES_PASSWORD=102030, POSTGRES_DB=chamados_facom]
    volumes: [postgres_data:/var/lib/postgresql/data]
volumes:
  postgres_data:`)

    await addFile("config/.env.example", "DATABASE_URL=postgresql://postgres:102030@localhost:5432/chamados_facom\nADMIN_EMAIL=admin\nADMIN_PASSWORD=102030")
    await addFile("docs/README_INSTALACAO.md", "# Instalação Chamados FACOM\n1. sudo ./install.sh\n2. Siga as instruções.")
    await addFile("docs/README_SSL.md", "# Configuração SSL\nO instalador usa Certbot para emissão automática.")

    // --- 5. CHECKSUMS FINAL ---
    await updateJob('Gerando checksums de integridade...', 90)
    const checksumContent = checksums.join('\n');
    zip.file("checksums/SHA256SUMS.txt", checksumContent);

    // --- 6. LOGS E FINALIZAÇÃO ---
    const report = {
      generated_at: timestamp,
      status: "completed",
      files_count: Object.keys(zip.files).length,
      contains_real_zip: true
    }
    await addFile("logs/export_report.json", JSON.stringify(report, null, 2))
    await addFile("logs/export_report.txt", `Chamados FACOM - Export Success\nDate: ${timestamp}\nStatus: OK`)

    const content = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" })
    
    let fileName = `instalador_facom_v2_${folderDate.replace(/[:.-]/g, '_')}.zip`
    const { error: storageError } = await supabaseClient.storage.from('backups').upload(fileName, content, { contentType: 'application/zip', upsert: true })
    if (storageError) throw storageError
    const { data: { publicUrl } } = supabaseClient.storage.from('backups').getPublicUrl(fileName)

    await supabaseClient.from('export_packages').insert({
      package_type: type, installer_type: installerType, file_name: fileName, file_url: publicUrl,
      file_size: content.length, generated_by: userId, status: 'completed', validation_status: 'valid'
    })

    await updateJob('Instalador avançado gerado com sucesso!', 100)
    await supabaseClient.from('export_jobs').update({ status: 'completed', progress: 100, current_step: 'Concluído!', file_name: fileName, file_url: publicUrl, finished_at: new Date().toISOString() }).eq('id', job.id)

    return new Response(JSON.stringify({ success: true, url: publicUrl }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

  } catch (error) {
    console.error(error);
    return new Response(JSON.stringify({ error: error.message }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 })
  }
})