# Integração OneDrive/SharePoint — Fase 1 + Anexos de Chamado

## Decisões já fechadas
- **Provider:** conector gerenciado da Lovable. Como o escopo escolhido é `Sites.ReadWrite.All` (corporativo, com pasta compartilhada da empresa), o conector correto é **Microsoft SharePoint** (gateway `microsoft_sharepoint`), não OneDrive pessoal. A UI continuará chamada "OneDrive / Armazenamento" para o usuário final, mas tecnicamente operamos sobre o Drive padrão de um Site do SharePoint.
- **Escopo Fase 1:** conexão, configuração administrativa, roteamento mínimo (Anexos de chamado + Prints de comentário), upload real, download, fallback para storage atual, auditoria.
- **Fora desta fase (ficam para fases seguintes):** relatos, relatórios, auditoria/exports, manutenção/backups, migração de arquivos antigos, fila de retry persistente (faremos apenas retry em memória com mensagem amigável), tela de Logs avançada (haverá apenas listagem básica).

## O que será entregue

### 1. Conector
- Vincular o conector **Microsoft SharePoint** ao projeto (`standard_connectors--connect`). Sem App Registration manual no Azure — o gateway cuida do OAuth e do refresh de token.
- Validar com `verify_credentials` antes de salvar configurações.

### 2. Banco de dados (aditivo, nada destrutivo)
Tabelas novas no schema `public` (com GRANTs + RLS + policies admin-only via `has_role`):
- `storage_integration_settings` — singleton com: site_id, site_web_url, drive_id, root_folder_path, root_folder_item_id, fallback_mode (`disabled` | `system_default`), status, last_verified_at.
- `storage_feature_routes` — uma linha por funcionalidade: `feature_key` (ex.: `ticket_attachment`, `ticket_comment_attachment`), `provider` (`system_default` | `onedrive` | `inherit`), `folder_template` (ex.: `Chamados/{ano}/{numero_chamado}/Abertura`), `enabled`.
- `storage_audit_logs` — eventos listados na seção 16 do prompt (sem tokens, sem conteúdo). Inclui `correlation_id`.

Em `ticket_attachments` (existente) **somente adicionar colunas opcionais** (sem mexer em dados):
- `storage_provider` text default `'system_default'`
- `onedrive_drive_id`, `onedrive_item_id`, `onedrive_web_url` text null
- `storage_provider_requested`, `storage_provider_effective` text null
- `fallback_reason` text null
- `checksum_sha256` text null

Migração será uma única chamada `supabase--migration` para revisão.

### 3. Edge Functions (Deno, gateway)
- `onedrive-verify` — chama `verify_credentials` do gateway, retorna status + identidade.
- `onedrive-list-sites` — `GET /sites?search=` para o admin escolher o Site.
- `onedrive-list-folders` — lista pastas do drive para escolher/criar pasta raiz.
- `onedrive-ensure-folder` — cria pasta (idempotente) resolvendo `folder_template` com variáveis (`{ano}`, `{numero_chamado}`).
- `onedrive-upload` — recebe arquivo (multipart), valida MIME/extensão/tamanho, faz `PUT /sites/{siteId}/drive/root:/{path}:/content` (≤4MB) ou upload session para maiores, retorna `drive_item_id`/`web_url`. Aplica fallback se configurado.
- `onedrive-download` — valida permissão do usuário sobre o chamado, retorna stream/URL temporária via `/content`.
- `onedrive-test-upload` — sobe `.txt` de teste sob confirmação.

Todas com CORS, validação Zod, checagem de role `admin` (via `has_role`) onde aplicável, e gravação em `storage_audit_logs`. Nenhum token Microsoft é exposto ao frontend.

### 4. Camada cliente
`src/services/fileStorageService.ts`:
- `uploadAttachment({ featureKey, file, context })` consulta `storage_feature_routes`, decide provider efetivo, chama edge function ou cai no upload atual.
- `getAttachmentUrl(attachment)` decide entre URL atual e edge function `onedrive-download`.
- Mantém 100% da assinatura atual usada pelos componentes de upload.

### 5. UI — Configurações
Nova rota `Configurações → OneDrive / Armazenamento` (admin-only) com abas:
1. **Conexão** — status, botão Conectar/Reconectar/Desconectar (abre fluxo do conector), conta/tenant.
2. **Pastas** — escolher Site SharePoint, pasta raiz, status.
3. **Roteamento por Funcionalidade** — tabela com Anexo de chamado + Print de comentário (demais features aparecem como "Em breve" desabilitadas), seletor de provider e `folder_template`.
4. **Teste de Upload** — confirmação + envio de `.txt` real, exibe resultado.
5. **Logs** — últimos 50 eventos de `storage_audit_logs`.

Padrão visual idêntico ao restante do app (mesmos tokens, shadcn, sem hardcode de cores).

### 6. Integração nos fluxos existentes (cirúrgica)
Apenas dois pontos de chamada são trocados para usar `fileStorageService.uploadAttachment` com `featureKey`:
- Anexos no formulário de novo chamado (`src/routes/tickets/new.tsx`).
- Anexos em comentários do detalhe do chamado (`src/routes/tickets/$ticketId.tsx`).
Visualização/download passa por `getAttachmentUrl`, que respeita `storage_provider` da linha — arquivos antigos continuam abrindo normalmente.

### 7. Feature flags
Adicionadas em `.env` (públicas, padrão `false`):
```
VITE_ENABLE_ONEDRIVE_STORAGE=false
VITE_ENABLE_ONEDRIVE_STORAGE_ROUTING=false
VITE_ENABLE_ONEDRIVE_MANUAL_TEST=false
VITE_ENABLE_ONEDRIVE_AUDIT_LOGS=false
```
Com tudo `false`, o sistema se comporta exatamente como hoje. Você liga em Preview.

### 8. Segurança
- RLS em todas as tabelas novas: leitura/escrita restritas a `has_role(auth.uid(), 'admin')`, exceto `storage_audit_logs` que admin lê e edge function (service_role) escreve.
- Edge functions checam role antes de operações administrativas e checam permissão do chamado antes de download.
- Validação MIME + extensão + tamanho; lista de bloqueio do prompt (exe, msi, bat, cmd, ps1, js, html, vbs, scr, jar, com, dll, docm, xlsm, iso, img, zip/rar/7z).
- Nenhum token vai para o cliente. Nenhum token vai para log.

### 9. Documentação
- `docs/ONEDRIVE_STORAGE_INTEGRATION.md`
- `docs/ONEDRIVE_STORAGE_INTEGRATION_ROLLBACK.md`
- `docs/ONEDRIVE_STORAGE_INTEGRATION_TESTES.md`
- `docs/ONEDRIVE_STORAGE_INTEGRATION_CHANGELOG.md`

## Rollback
1. Desligar as 4 feature flags → sistema volta ao comportamento atual instantaneamente.
2. Desconectar o conector Microsoft SharePoint nas configurações da Lovable.
3. Tabelas novas e colunas aditivas em `ticket_attachments` ficam, mas sem efeito. Drop opcional via migração reversa documentada no rollback.md.

## O que **não** vou fazer (respeitando a Regra Máxima)
- Não tocar em login, SSO, recuperação de senha, DNS, Resend, e-mails.
- Não apagar nenhum anexo, print, log ou tabela.
- Não migrar arquivos antigos.
- Não publicar em produção — entrega fica em Preview.

## Pergunta antes de executar
Se aprovado, eu começo chamando `standard_connectors--connect` para vincular o conector Microsoft SharePoint. Confirma seguir por aí? Se preferir mesmo o conector **Microsoft OneDrive** (drive pessoal do admin, sem SharePoint), me avise — nesse caso troco o escopo efetivo para `Files.ReadWrite` mesmo tendo pedido `Sites.ReadWrite.All`.
