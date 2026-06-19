# Padrão do sistema: tarja "NOVO" em funcionalidades recentes

Toda nova funcionalidade, menu, botão ou tela deve nascer com uma tarja
laranja **NOVO** ao lado, visível por **7 dias por usuário**. Quando o
usuário interage (clica no item ou abre a tela), a tarja some apenas para
ele. Após o prazo configurado, a tarja some para todos automaticamente.

## Como usar

1. **Cadastre a release** em `system_feature_releases` (via migration):
   ```sql
   INSERT INTO public.system_feature_releases
     (feature_key, label, description, route, released_at, expires_after_days)
   VALUES
     ('minha_nova_feature', 'NOVO',
      'Descrição curta da novidade',
      '/rota/principal', now(), 7);
   ```
   `feature_key` é um identificador único (snake_case).

2. **Renderize o badge** no componente alvo:
   ```tsx
   import { NewBadge } from "@/components/ui/new-badge";

   <Button>
     Minha ação
     <NewBadge featureKey="minha_nova_feature" />
   </Button>
   ```

3. **Para telas inteiras**, use `autoSeenOnMount` no título — assim que o
   usuário abre a página, a tarja desaparece para ele:
   ```tsx
   <h1>Minha Tela <NewBadge featureKey="minha_nova_feature" autoSeenOnMount /></h1>
   ```

## Como funciona

- `useNewFeatureBadge(featureKey)` consulta `system_feature_releases`
  ativas e `user_feature_release_views` do usuário logado.
- O hook usa cache em `sessionStorage` (5 min) para não consultar a cada
  render.
- Quando o usuário marca como visto (clique no badge ou
  `autoSeenOnMount`), um upsert em `user_feature_release_views` registra
  a interação.

## Padrão obrigatório a partir de agora

> Toda funcionalidade nova **deve** ser acompanhada de uma entrada em
> `system_feature_releases` e do `<NewBadge featureKey="..." />` no item
> da UI correspondente. Isso vale para menus, botões, abas, modais e
> telas. Sem cadastro = sem tarja = usuário não percebe a novidade.

## Releases desta entrega

| feature_key                              | Onde aparece                                  |
| ---------------------------------------- | --------------------------------------------- |
| admin_storage_onedrive_page              | Título da tela /admin/storage-onedrive        |
| admin_storage_onedrive_templates         | Aba "Roteamento"                              |
| admin_storage_onedrive_retry_queue       | Aba "Fila de retry"                           |
| admin_storage_onedrive_audit_filters     | Aba "Logs"                                    |
