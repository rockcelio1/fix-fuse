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
        current_step: 'Iniciando exportação definitiva v2...',
        progress: 2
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
    const validationErrors: string[] = []

    const addFile = async (path: string, content: string | Uint8Array) => {
      zip.file(path, content);
      const hash = await sha256(content);
      checksums.push(`${hash}  ${path}`);
    }

    // --- 2. APPLICATION SOURCE (REAL) ---
    await updateJob('Recuperando código-fonte real do sistema...', 10)
    let appIncluded = false
    try {
      const { data: appZipBlob, error: downloadError } = await supabaseClient.storage.from('backups').download('system/app_source.zip')
      if (downloadError) throw downloadError
      
      const appZipData = await appZipBlob.arrayBuffer()
      const appZip = await JSZip.loadAsync(appZipData)
      
      const fileNames = Object.keys(appZip.files)
      for (const fileName of fileNames) {
        if (!appZip.files[fileName].dir) {
          const content = await appZip.files[fileName].async('uint8array')
          await addFile(`app/${fileName}`, content)
        }
      }
      appIncluded = true
    } catch (e) {
      console.error("Erro ao incluir código-fonte:", e)
      validationErrors.push(`Falha crítica: Não foi possível incluir o código-fonte do app. Erro: ${e.message}`)
    }

    // --- 3. DATABASE EXPORT ---
    await updateJob('Exportando Banco de Dados (Schema e Dados)...', 30)
    const { data: tablesRaw } = await supabaseClient.from('pg_catalog.pg_tables').select('tablename').eq('schemaname', 'public')
    const tableNames = tablesRaw?.map(t => t.tablename) || []
    
    let schemaSql = `-- Chamados FACOM - Database Schema\n-- Gerado em: ${timestamp}\n\nCREATE SCHEMA IF NOT EXISTS public;\n\n`
    let seedSql = `-- Chamados FACOM - Seed Data\n-- Gerado em: ${timestamp}\n\n`
    let tablesCount = 0

    for (const tableName of tableNames) {
      if (['export_jobs', 'export_packages', 'audit_logs'].includes(tableName)) continue;
      
      const { data: columns } = await supabaseClient
        .from('information_schema.columns')
        .select('column_name, data_type, is_nullable, column_default')
        .eq('table_name', tableName).eq('table_schema', 'public').order('ordinal_position')

      if (columns && columns.length > 0) {
        tablesCount++
        schemaSql += `-- Table: ${tableName}\nCREATE TABLE IF NOT EXISTS public.${tableName} (\n`
        schemaSql += columns.map(c => {
          let type = c.data_type.toUpperCase()
          if (type === 'USER-DEFINED') type = 'TEXT' // Fallback para enums se não soubermos o nome
          return `  ${c.column_name} ${type}${c.is_nullable === 'NO' ? ' NOT NULL' : ''}${c.column_default ? ` DEFAULT ${c.column_default}` : ''}`
        }).join(',\n')
        schemaSql += `\n);\n\n`

        const { data: rows } = await supabaseClient.from(tableName).select('*').limit(1000)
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
    
    await addFile("database/schema.sql", schemaSql)
    await addFile("database/seed.sql", seedSql)
    await addFile("database/database_dump.sql", schemaSql + "\n" + seedSql)
    await addFile("database/migrations/001_full_schema.sql", schemaSql + "\n" + seedSql)

    // --- 4. INSTALLER SCRIPTS (REAIS) ---
    await updateJob('Gerando scripts de instalação automatizados...', 60)
    
    const installSh = `#!/bin/bash
# INSTALADOR AUTOMATIZADO CHAMADOS FACOM
set -e
echo "=================================================="
echo "   INSTALADOR CHAMADOS FACOM - VPS/LINUX/DOCKER   "
echo "=================================================="

if [ "$EUID" -ne 0 ]; then echo "Erro: Execute como root (sudo)."; exit 1; fi

# 1. Validar integridade
echo "[1/7] Validando integridade do pacote..."
if [ -f "checksums/SHA256SUMS.txt" ]; then
    sha256sum -c checksums/SHA256SUMS.txt || { echo "Erro: Arquivos corrompidos."; exit 1; }
else
    echo "Aviso: Arquivo de checksum não encontrado. Continuando..."
fi

# 2. Permissões
echo "[2/7] Configurando permissões..."
chmod +x installer/*.sh
chmod +x database/*.sh
chmod +x docker/*.sh

# 3. Detectar ambiente
DOCKER_INSTALLED=false
if command -v docker &> /dev/null; then DOCKER_INSTALLED=true; fi

# 4. Perguntas
read -p "Deseja instalar via Docker? (S/n): " USE_DOCKER
USE_DOCKER=\${USE_DOCKER:-S}

read -p "Domínio (ex: chamados.facom.edu.br): " DOMAIN
read -p "E-mail do Administrador: " ADMIN_EMAIL
read -s -p "Senha do Administrador (min 6 chars): " ADMIN_PASS
echo ""

# 5. Instalação
if [[ "$USE_DOCKER" =~ ^[Ss]$ ]]; then
    ./installer/install-docker.sh "$DOMAIN" "$ADMIN_EMAIL" "$ADMIN_PASS"
else
    ./installer/install-linux.sh "$DOMAIN" "$ADMIN_EMAIL" "$ADMIN_PASS"
fi

# 6. Finalização
echo "=================================================="
echo "INSTALAÇÃO CONCLUÍDA COM SUCESSO!"
echo "URL: https://$DOMAIN"
echo "Admin: $ADMIN_EMAIL"
echo "Senha: [A senha que você definiu]"
echo "=================================================="
`
    await addFile("install.sh", installSh)

    const installDockerSh = `#!/bin/bash
DOMAIN=$1
ADMIN_EMAIL=$2
ADMIN_PASS=$3
set -e

echo "Instalando via Docker..."

# Gerar senhas aleatórias
DB_PASS=$(openssl rand -base64 16)
JWT_SECRET=$(openssl rand -base64 32)

# Configurar .env
mkdir -p config
cat <<EOF > config/.env
APP_NAME=Chamados FACOM
APP_URL=https://$DOMAIN
APP_PORT=3000
POSTGRES_DB=chamados_facom
POSTGRES_USER=facom_user
POSTGRES_PASSWORD=$DB_PASS
DATABASE_URL=postgresql://facom_user:$DB_PASS@db:5432/chamados_facom
ADMIN_EMAIL=$ADMIN_EMAIL
ADMIN_PASSWORD=$ADMIN_PASS
JWT_SECRET=$JWT_SECRET
EOF

# Subir Docker
echo "Iniciando Docker Compose..."
docker-compose -f docker/docker-compose.yml up -d --build

echo "Aguardando banco de dados subir..."
for i in {1..30}; do
    if docker-compose -f docker/docker-compose.yml exec -T db pg_isready -U facom_user -d chamados_facom; then
        break
    fi
    sleep 2
done

# Aplicar schema e seed
echo "Restaurando banco de dados..."
docker-compose -f docker/docker-compose.yml exec -T db psql -U facom_user -d chamados_facom -f /docker-entrypoint-initdb.d/schema.sql
docker-compose -f docker/docker-compose.yml exec -T db psql -U facom_user -d chamados_facom -f /docker-entrypoint-initdb.d/seed.sql

# Configurar SSL se solicitado
read -p "Deseja configurar SSL automático com Certbot? (s/N): " SETUP_SSL
if [[ "$SETUP_SSL" =~ ^[Ss]$ ]]; then
    echo "Configurando Certbot..."
    docker-compose -f docker/docker-compose.yml run --rm certbot certonly --webroot --webroot-path /var/www/certbot -d $DOMAIN
fi

# Configurar Backup Agendado
echo "Configurando backup diário (03:00)..."
(crontab -l 2>/dev/null; echo "0 3 * * * $(pwd)/installer/backup.sh") | crontab -

echo "Instalação Docker concluída!"
`
    await addFile("installer/install-docker.sh", installDockerSh)

    const installLinuxSh = `#!/bin/bash
DOMAIN=$1
ADMIN_EMAIL=$2
ADMIN_PASS=$3
set -e

echo "Instalando via Linux Nativo (Node.js + PostgreSQL)..."

# Instalar dependências
apt-get update && apt-get install -y nodejs npm postgresql postgresql-contrib certbot nginx

# Configurar Banco
DB_PASS=$(openssl rand -base64 16)
sudo -u postgres psql -c "CREATE USER facom_user WITH PASSWORD '$DB_PASS';"
sudo -u postgres psql -c "CREATE DATABASE chamados_facom OWNER facom_user;"
sudo -u postgres psql -d chamados_facom -f database/schema.sql
sudo -u postgres psql -d chamados_facom -f database/seed.sql

# Configurar App
cd app
npm install
npm run build

# Configurar PM2
npm install -g pm2
pm2 start npm --name "chamados-facom" -- start
pm2 save
pm2 startup

# Configurar Nginx e SSL
echo "Configurando Nginx..."
cat <<EOF > /etc/nginx/sites-available/chamados
server {
    listen 80;
    server_name $DOMAIN;
    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host \\$host;
    }
}
EOF
ln -s /etc/nginx/sites-available/chamados /etc/nginx/sites-enabled/
nginx -t && systemctl restart nginx

# SSL
certbot --nginx -d $DOMAIN --non-interactive --agree-tos -m $ADMIN_EMAIL

# Backup
echo "Configurando backup agendado..."
(crontab -l 2>/dev/null; echo "0 3 * * * $(pwd)/installer/backup.sh") | crontab -

echo "Instalação Linux concluída!"
`
    await addFile("installer/install-linux.sh", installLinuxSh)


    const backupSh = `#!/bin/bash
# SCRIPT DE BACKUP AUTOMATIZADO CHAMADOS FACOM
set -e

# Configurações
BACKUP_DIR=\${BACKUP_PATH:-./backups}
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
RETENTION_DAYS=\${BACKUP_RETENTION_DAYS:-30}

mkdir -p $BACKUP_DIR
echo "Iniciando backup [$TIMESTAMP]..."

# 1. Backup do Banco de Dados
if command -v docker &> /dev/null && [ "$(docker ps -q -f name=db)" ]; then
    echo "Exportando banco via Docker..."
    docker exec db pg_dump -U \${POSTGRES_USER:-facom_user} \${POSTGRES_DB:-chamados_facom} > database/backup_db_$TIMESTAMP.sql
else
    echo "Exportando banco via PostgreSQL Local..."
    pg_dump -U \${POSTGRES_USER:-facom_user} \${POSTGRES_DB:-chamados_facom} > database/backup_db_$TIMESTAMP.sql
fi

# 2. Compactar tudo
echo "Criando arquivo comprimido..."
tar -czf $BACKUP_DIR/full_backup_$TIMESTAMP.tar.gz \
    config/ \
    app/ \
    database/backup_db_$TIMESTAMP.sql \
    logs/

# 3. Limpar dump temporário
rm database/backup_db_$TIMESTAMP.sql

# 4. Política de Retenção
echo "Limpando backups antigos (mais de $RETENTION_DAYS dias)..."
find $BACKUP_DIR -name "full_backup_*.tar.gz" -mtime +$RETENTION_DAYS -delete

echo "Backup concluído com sucesso: $BACKUP_DIR/full_backup_$TIMESTAMP.tar.gz"
`
    await addFile("installer/backup.sh", backupSh)


    const restoreSh = `#!/bin/bash
# SCRIPT DE RESTAURAÇÃO
BACKUP_FILE=$1
if [ -z "$BACKUP_FILE" ]; then echo "Uso: ./restore.sh <caminho_do_backup>"; exit 1; fi

echo "Restaurando backup $BACKUP_FILE..."
tar -xzf $BACKUP_FILE -C .

if command -v docker &> /dev/null && [ "$(docker ps -q -f name=db)" ]; then
    cat database/last_dump.sql | docker exec -i db psql -U facom_user chamados_facom
fi
echo "Restauração concluída."
`
    await addFile("installer/restore.sh", restoreSh)

    const healthcheckSh = `#!/bin/bash
# VERIFICAÇÃO DE SAÚDE DO SISTEMA
echo "Checando serviços..."
if command -v docker &> /dev/null; then
    docker ps | grep -E "app|db"
else
    pm2 status || systemctl status nginx
fi
echo "Verificação finalizada."
`
    await addFile("installer/healthcheck.sh", healthcheckSh)

    // --- 5. DOCKER FILES ---
    const dockerfile = `FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci || npm install
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY ../docker/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
`
    await addFile("docker/Dockerfile", dockerfile)

    const dockerCompose = `version: '3.8'
services:
  app:
    build:
      context: ../app
      dockerfile: ../docker/Dockerfile
    restart: always
    ports:
      - "\${APP_PORT:-3000}:80"
    env_file:
      - ../config/.env
    depends_on:
      db:
        condition: service_healthy
    volumes:
      - ../app:/app
      - /app/node_modules

  db:
    image: postgres:15-alpine
    restart: always
    environment:
      POSTGRES_DB: \${POSTGRES_DB:-chamados_facom}
      POSTGRES_USER: \${POSTGRES_USER:-facom_user}
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ../database:/docker-entrypoint-initdb.d
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \${POSTGRES_USER:-facom_user} -d \${POSTGRES_DB:-chamados_facom}"]
      interval: 10s
      timeout: 5s
      retries: 5

  certbot:
    image: certbot/certbot
    volumes:
      - ./certbot/conf:/etc/letsencrypt
      - ./certbot/www:/var/www/certbot
    entrypoint: "/bin/sh -c 'trap exit TERM; while :; do certbot renew; sleep 12h & wait \\${!}; done;'"

volumes:
  postgres_data:
`
    await addFile("docker/docker-compose.yml", dockerCompose)


    const nginxConf = `server {
    listen 80;
    server_name localhost;

    location / {
        root /usr/share/nginx/html;
        index index.html index.htm;
        try_files $uri $uri/ /index.html;
    }

    error_page 500 502 503 504 /50x.html;
    location = /50x.html {
        root /usr/share/nginx/html;
    }
}
`
    await addFile("docker/nginx.conf", nginxConf)

    // --- 6. CONFIG & DOCS ---
    const envExample = `APP_NAME=Chamados FACOM
APP_ENV=production
APP_URL=https://chamados.facom.edu.br
APP_PORT=3000

POSTGRES_DB=chamados_facom
POSTGRES_USER=facom_user
POSTGRES_PASSWORD=altere_esta_senha
DATABASE_URL=postgresql://facom_user:altere_esta_senha@db:5432/chamados_facom

BACKUP_ENABLED=true
BACKUP_RETENTION_DAYS=30
BACKUP_PATH=/opt/chamados-facom/backups
`
    await addFile("config/.env.example", envExample)

    const readme = `# Chamados FACOM - Guia de Instalação

## Pré-requisitos
- Linux (Ubuntu/Debian recomendado)
- Docker e Docker Compose (para instalação via Docker)
- Node.js 20+ e PostgreSQL 15+ (para instalação manual)

## Instalação Rápida
1. Extraia o pacote.
2. Execute \`sudo ./install.sh\`.
3. Siga as instruções na tela.

## Backup e Restauração
- Backup: \`./installer/backup.sh\`
- Restauração: \`./installer/restore.sh <caminho_do_backup>\`

## Suporte
Consulte \`docs/TROUBLESHOOTING.md\` para problemas comuns.
`
    await addFile("docs/README_INSTALACAO.md", readme)
    await addFile("docs/TROUBLESHOOTING.md", "# Troubleshooting\n1. Verifique os logs: `docker-compose logs -f`\n2. Verifique permissões: `chmod +x installer/*.sh`")

    // --- 7. REPORT & VALIDATION ---
    await updateJob('Validando integridade do pacote gerado...', 85)
    
    // Verificações Críticas
    const appZipFiles = zip.folder("app")?.files || {};
    const hasPackageJson = !!Object.keys(appZipFiles).find(k => k.endsWith("package.json"));
    const hasIndexHtml = !!Object.keys(appZipFiles).find(k => k.endsWith("index.html"));
    const hasViteConfig = !!Object.keys(appZipFiles).find(k => k.includes("vite.config"));
    const hasSchemaSql = !!zip.file("database/schema.sql");
    const hasDockerCompose = !!zip.file("docker/docker-compose.yml");

    if (!hasPackageJson) validationErrors.push("Arquivo crítico ausente: /app/package.json");
    if (!hasIndexHtml) validationErrors.push("Arquivo crítico ausente: /app/index.html");
    if (!hasViteConfig) validationErrors.push("Arquivo crítico ausente: /app/vite.config");
    if (!hasSchemaSql) validationErrors.push("Arquivo crítico ausente: /database/schema.sql");
    if (tablesCount < 5) validationErrors.push(`Banco de Dados incompleto: Apenas ${tablesCount} tabelas encontradas.`);
    if (!hasDockerCompose) validationErrors.push("Arquivo crítico ausente: /docker/docker-compose.yml");

    const report = {
      timestamp,
      status: validationErrors.length === 0 ? "valid" : "invalid",
      app_included: appIncluded,
      package_json_found: hasPackageJson,
      index_html_found: hasIndexHtml,
      vite_config_found: hasViteConfig,
      schema_tables_count: tablesCount,
      docker_included: hasDockerCompose,
      scripts_included: true,
      errors: validationErrors
    }

    await addFile("logs/export_report.json", JSON.stringify(report, null, 2))
    await addFile("logs/export_report.txt", `Relatório de Exportação\nStatus: ${report.status}\nData: ${timestamp}\nErros: ${validationErrors.join(', ')}`)

    if (report.status === "invalid") {
       throw new Error(`Pacote inválido: ${validationErrors.join('; ')}`)
    }

    // --- 8. CHECKSUMS & FINALIZATION ---
    await updateJob('Calculando Checksums e Finalizando ZIP...', 95)
    await addFile("checksums/SHA256SUMS.txt", checksums.join('\n'))
    
    const zipContent = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" })
    const fileName = `instalador_facom_v2_${folderDate.replace(/[:.-]/g, '_')}.zip`

    const { error: storageError } = await supabaseClient.storage.from('backups').upload(fileName, zipContent, { contentType: 'application/zip', upsert: true })
    if (storageError) throw storageError

    const { data: { publicUrl } } = supabaseClient.storage.from('backups').getPublicUrl(fileName)

    await supabaseClient.from('export_packages').insert({
      package_type: type, installer_type: installerType, file_name: fileName, file_url: publicUrl,
      file_size: zipContent.length, generated_by: userId, status: 'completed', validation_status: 'valid'
    })

    await updateJob('Exportação Concluída!', 100)
    await supabaseClient.from('export_jobs').update({ status: 'completed', progress: 100, current_step: 'Concluído!', file_name: fileName, file_url: publicUrl, finished_at: new Date().toISOString() }).eq('id', job.id)

    return new Response(JSON.stringify({ success: true, url: publicUrl }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

  } catch (error) {
    console.error(error)
    return new Response(JSON.stringify({ error: error.message }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 })
  }
})