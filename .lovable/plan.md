As melhorias solicitadas abrangem ajustes de interface (UI), configuração de e-mail externo, exportação/backup de dados e preparação para deploy em VPS via Docker.

### Parte 1 e 2: Ajustes de Botões da IA
- **src/routes/tickets/new.tsx**: Redimensionar o botão "Assistente Virtual" para evitar texto cortado em todas as resoluções.
- **src/components/HelpAssistant.tsx**: Centralizar texto/ícone no botão redondo flutuante. Usar "IA" como rótulo compacto e adicionar tooltip "Falar com Assistente Virtual" para evitar quebra de texto.

### Parte 3: Tela de Conversa com IA
- **src/components/tickets/TicketAIConsultant.tsx**:
    - Adicionar `autoFocus` ao campo de entrada de texto.
    - Garantir que o campo de digitação esteja visível sem rolagem ao abrir o chat.
    - Ajustar a altura da janela (80vh desktop, adaptável mobile).
    - Implementar scroll automático para o final da conversa ao abrir e ao receber novas mensagens.

### Parte 4 e 5: Configuração de E-mail e Camada Única (emailService)
- **Migrations Database**: 
    - Criar tabela `system_settings` para armazenar configurações globais (provedor de e-mail, credenciais SMTP criptografadas, etc.).
    - Criar tabela `backups` para registro de jobs de backup.
- **supabase/functions/_shared/email-helper.ts**: Criar um helper unificado que identifique o provedor ativo (`lovable`, `smtp`, `brevo`, `resend`, `sendgrid`) e execute o envio apropriado.
- **supabase/functions/send-email/index.ts**: Atualizar para utilizar o novo `email-helper.ts`.
- **src/utils/emailService.ts**: Consolidar como o ponto único de entrada para disparos do frontend.

### Parte 6, 7 e 8: Backup, Exportação e Importação
- **supabase/functions/backup-manager**: Criar uma nova Edge Function para lidar com geração de backups (SQL dump + JSON data) e importação.
- **src/routes/admin.backups.tsx**: Nova tela para gerenciamento de backups, exportação total (ZIP) e importação.

### Parte 9 a 13: Preparação para VPS e Docker
- **Pasta `deploy/`**:
    - `Dockerfile`: Configuração para containerizar a aplicação.
    - `docker-compose.yml`: Orquestração de frontend, backend e banco de dados.
    - `install.sh` / `update.sh`: Scripts de automação para instalação em Linux.
    - `.env.example`: Arquivo de exemplo com todas as variáveis necessárias.
    - `README_DEPLOY.md`: Guia completo de instalação em português.

### Parte 14: Painel de Saúde do Sistema
- **src/routes/admin.health.tsx**: Nova tela administrativa para monitorar status do banco, e-mail, fila e espaço em disco.

### Detalhes Técnicos
- O sistema continuará usando Supabase/PostgreSQL como recomendação principal, mas a arquitetura via Docker facilitará a portabilidade.
- As credenciais sensíveis serão gerenciadas estritamente via variáveis de ambiente ou `system_settings` protegidas.

---

**Nota**: Algumas funcionalidades de "importação" total de banco de dados via frontend no Supabase podem ter limitações de permissão. Implementaremos via Edge Function com service role para garantir a execução correta das queries SQL.
