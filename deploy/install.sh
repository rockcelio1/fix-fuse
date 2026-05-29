#!/bin/bash

echo "🚀 Iniciando instalação do Chamados FACOM..."

# Verificar Docker
if ! [ -x "$(command -v docker)" ]; then
  echo "❌ Erro: Docker não está instalado." >&2
  exit 1
fi

# Criar rede do docker se não existir
docker network create app-network 2>/dev/null

# Subir containers
docker-compose up -d

echo "✅ Sistema instalado e rodando!"
echo "Acesse o painel para configurar o primeiro acesso."
