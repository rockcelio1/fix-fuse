
## Onde fica a configuração do OneDrive hoje

Menu lateral do admin → **Administração → Armazenamento OneDrive** (rota `/admin/storage-onedrive`).
Se não aparecer no menu, abro também o atalho na página **Administração → Integrações** apontando para a mesma rota.

---

## 1. Templates de pasta por tipo de anexo

Hoje existe 1 template global. Vou trocar por 3 campos editáveis na aba **Roteamento**:

- **Chamado (anexo de abertura)** — default: `Chamados/{ano}/{numero_chamado}/Abertura`
- **Print / screenshot** — default: `Chamados/{ano}/{numero_chamado}/Prints`
- **Comentário** — default: `Chamados/{ano}/{numero_chamado}/Comentarios/{comentario_id}`

Placeholders suportados: `{ano}`, `{mes}`, `{numero_chamado}`, `{ticket_id}`, `{comentario_id}`, `{user_id}`.
Salvos em `storage_feature_routes` (1 linha por `feature_key`: `ticket_attachment`, `ticket_screenshot`, `ticket_comment_attachment`). A `fileStorageService` já lê por `featureKey` — só preciso passar a chave correta nos pontos de upload.

## 2. Fila de retry com auditoria

Nova tabela `onedrive_upload_queue`:
- `attachment_id`, `feature_key`, `target_path`, `payload_ref` (bucket temporário onde o binário fica), `attempts`, `next_attempt_at`, `status` (`pending|processing|success|failed_permanent`), `last_error`.

Fluxo:
1. Upload tenta OneDrive direto (comportamento atual).
2. Em falha temporária (5xx / 429 / timeout / token), o arquivo é salvo no bucket Supabase (fallback já existente) **e** enfileirado.
3. Edge function `onedrive-retry-worker` agendada via `pg_cron` a cada 2 min: pega itens `pending` com `next_attempt_at <= now()`, tenta upload, em sucesso atualiza `ticket_attachments` (provider → `onedrive`, item_id, web_url) e remove do bucket; em falha incrementa `attempts` com backoff exponencial (2, 5, 15, 60 min, máx 5 tentativas → `failed_permanent`).
4. Cada tentativa grava em `storage_audit_logs` (`action`: `retry_attempt`, `retry_success`, `retry_failed_permanent`).

Erros 4xx (auth/scope/path) marcam `failed_permanent` imediatamente — não adianta repetir.

## 3. Botão "Reenviar falhas"

Na aba **Auditoria** da tela admin:
- Botão **Reenviar anexos com falha** → invoca edge function `onedrive-requeue-failed` que pega `ticket_attachments` com `fallback_reason IS NOT NULL` (últimos 30 dias) ou itens `failed_permanent` da fila e reenfileira com `attempts = 0`.
- Confirmação via modal, toast com contagem (`X reenfileirados, Y ignorados por já estarem no OneDrive`).
- Fallback no bucket permanece intacto até o retry ter sucesso.

## 4. Filtros e busca nos logs

Aba **Auditoria** ganha barra de filtros sobre `storage_audit_logs`:
- Busca textual (nome do arquivo, ticket número, usuário).
- Select **Ação** (upload, download, retry_attempt, retry_success, requeue, …).
- Select **Status** (success / failed / fallback / permanent_failure).
- Select **Provedor efetivo** (onedrive / system_default).
- Range de datas (últimos 24h, 7d, 30d, custom).
- Paginação (50/página) e botão **Exportar CSV** dos resultados filtrados.

## 5. Badge "NOVO" global (7 dias por usuário)

Padrão novo do sistema. Implementação:

- Nova tabela `system_feature_releases` (id, `feature_key` único, `label`, `route`, `released_at`, `expires_after_days` default 7, `active`).
- Nova tabela `user_feature_release_views` (`user_id`, `feature_key`, `seen_at`) — marca quando o usuário "viu/clicou" no item.
- Hook `useNewFeatureBadge(featureKey)` retorna `{ isNew }` se: release ativa, `now() < released_at + expires_after_days` **e** sem registro em `user_feature_release_views`.
- Componente `<NewBadge featureKey="..." />` — tarja laranja `NOVO`, posicionada absoluta ao lado do alvo. Some sozinha após 7 dias ou quando o usuário interage com o item.
- Wrapper utilitário em `MenuItem`/`SidebarItem` para aplicar automaticamente quando o item tiver `featureKey`.
- Seed inicial: registrar releases para tudo o que entrou nesta entrega (`storage_onedrive_admin`, `storage_onedrive_retry`, `storage_onedrive_filters`, `storage_onedrive_templates`).

A partir daqui, **toda nova funcionalidade que eu adicionar** deve incluir uma linha em `system_feature_releases` + `featureKey` no menu/botão correspondente. Vou documentar isso em `docs/NEW_FEATURE_BADGE.md` como regra padrão.

---

## Arquivos previstos

**Migrations**
- `onedrive_upload_queue` + RLS + grants + trigger updated_at.
- Ajuste em `storage_feature_routes` para suportar 3 chaves; seed dos defaults.
- `system_feature_releases`, `user_feature_release_views` + RLS + grants.
- Cron job pg_cron chamando `onedrive-retry-worker` a cada 2 min.

**Edge functions (novas)**
- `supabase/functions/onedrive-retry-worker/index.ts`
- `supabase/functions/onedrive-requeue-failed/index.ts`

**Edge functions (ajuste)**
- `onedrive-upload`: em falha temporária, gravar fallback + enfileirar.

**Frontend**
- `src/routes/admin.storage-onedrive.tsx`: 3 abas (Conexão / Roteamento / Auditoria) com filtros, busca, exportar CSV, botão reenviar.
- `src/services/fileStorageService.ts`: passar `featureKey` correto (`ticket_attachment`, `ticket_screenshot`, `ticket_comment_attachment`); função de enfileiramento.
- Componentes `NewBadge`, hook `useNewFeatureBadge`, integração no `Sidebar`/`MenuItem`.
- Tela `/admin/storage-onedrive` registrada em `system_feature_releases` com badge.

**Docs**
- `docs/ONEDRIVE_STORAGE_INTEGRATION.md` atualizado com fila/retry e templates.
- `docs/NEW_FEATURE_BADGE.md` (regra padrão para novas funcionalidades).

Confirma para eu executar? Se quiser, posso quebrar em duas entregas: (A) Templates + filtros + reenviar + fila de retry; (B) Badge NOVO global + integração no menu.
