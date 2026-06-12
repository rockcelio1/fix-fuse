# Guia de Instalação Chamados FACOM (VPS)

Este guia explica como instalar o sistema Chamados FACOM em um servidor Linux próprio utilizando Docker.

## Requisitos
- Servidor Linux (Ubuntu 22.04+ recomendado)
- Docker e Docker Compose instalados
- Domínio configurado apontando para o IP do servidor
- Porta 80 e 443 liberadas no firewall

## Passo a Passo

1. **Clone os arquivos** para o servidor.
2. **Configure o ambiente**:
   ```bash
   cp .env.example .env
   nano .env
   ```
   Preencha as variáveis de banco de dados e e-mail.

3. **Instalação Automática**:
   ```bash
   chmod +x install.sh
   ./install.sh
   ```

4. **Certificado SSL (Opcional)**:
   Recomendamos o uso do Certbot para HTTPS.

## Backup e Restauração
- Para backup manual: `./backup.sh`
- Os backups são salvos na pasta `./backups`

---
Desenvolvido para Sistema de chamados FACOM.
