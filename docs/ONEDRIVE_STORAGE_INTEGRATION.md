# Integração OneDrive — Fase 1 (Casca + Infraestrutura)

## Status
**Fase 1 entregue.** Sistema continua se comportando exatamente como antes: nenhum anexo, print ou fluxo de upload foi alterado. Toda a integração só passa a operar quando as feature flags forem ligadas e a etapa de upload real (Fase 2) for entregue.

## O que foi entregue

### Banco de dados (aditivo)
- `storage_integration_settings` — singleton de configuração (provider, status, conta, pasta raiz, fallback).
- `storage_feature_routes` — uma linha por funcionalidade, com `provider` (`inherit` | `system_default` | `onedrive` | `disabled`) e `folder_template`.
- `storage_audit_logs` — eventos de armazenamento (sem tokens, sem conteúdo).
- `ticket_attachments` recebeu colunas **opcionais**: `storage_provider`, `onedrive_drive_id`, `onedrive_item_id`, `onedrive_web_url`, `storage_provider_requested`, `storage_provider_effective`, `fallback_reason`, `checksum_sha256`. Anexos existentes continuam com `storage_provider = 'system_default'`.
- RLS: leitura/escrita das duas primeiras restritas a `administrador` via `has_role`. `storage_feature_routes` também é legível por qualquer usuário autenticado (para o `fileStorageService` decidir destino). `storage_audit_logs` só admin lê — escrita virá das edge functions (service role) na Fase 2.
- Seed: duas features pré-cadastradas como `inherit` (Anexo de chamado, Anexo/print de comentário).

### Cliente
- `src/services/fileStorageService.ts` — função `resolveStorageRoute(featureKey)` decide o provider efetivo. Sem flags ligadas, devolve sempre `system_default`.
- Cache local de 60s para reduzir chamadas.

### UI
- Nova rota admin **`/admin/storage-onedrive`** com 3 abas: Conexão, Roteamento, Logs.
- Avisa visualmente quando a feature flag está desligada.

### Feature flags (`.env`, todas em `false`)
```
VITE_ENABLE_ONEDRIVE_STORAGE
VITE_ENABLE_ONEDRIVE_STORAGE_ROUTING
VITE_ENABLE_ONEDRIVE_MANUAL_TEST
VITE_ENABLE_ONEDRIVE_AUDIT_LOGS
```

### Conector
Vinculado: **Microsoft OneDrive** (gerenciado pela Lovable). Secret `MICROSOFT_ONEDRIVE_API_KEY` disponível para edge functions futuras.

## O que NÃO foi feito nesta fase
- Edge functions de upload/download/verify/test (Fase 2).
- Troca dos pontos de upload em `tickets/new.tsx` e `tickets/$ticketId.tsx` (Fase 2 — após upload funcionar).
- Migração de arquivos antigos (intencionalmente fora do escopo, conforme prompt).

## Rollback
1. Manter as flags em `false` (já é o padrão) → comportamento atual preservado.
2. Para remover totalmente, basta `DROP` das três tabelas novas e das colunas aditivas em `ticket_attachments` — todas são opcionais e não são lidas/escritas pelos fluxos atuais.
3. Desvincular o conector Microsoft OneDrive pelo painel da Lovable.

## Próximos passos sugeridos (Fase 2)
1. Edge function `onedrive-verify` (gateway `microsoft_onedrive` + `verify_credentials`).
2. Edge function `onedrive-upload` (PUT `/me/drive/root:/{path}:/content`).
3. Edge function `onedrive-download` (com checagem de permissão sobre o chamado).
4. Trocar pontos de upload em `tickets/new.tsx` e `tickets/$ticketId.tsx` para passar pelo `fileStorageService`.
5. Ligar `VITE_ENABLE_ONEDRIVE_STORAGE` e `VITE_ENABLE_ONEDRIVE_STORAGE_ROUTING` em Preview e testar.
