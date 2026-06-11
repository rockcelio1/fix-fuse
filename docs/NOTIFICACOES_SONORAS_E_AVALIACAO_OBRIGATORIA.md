# Notificações Sonoras e Avaliação Obrigatória

## Escopo
Este documento detalha a implementação das notificações sonoras imediatas para administradores e solicitantes, bem como a regra de bloqueio de novos chamados para usuários com avaliações pendentes.

## Arquivos Alterados
- `src/components/NotificationBell.tsx`: Implementação de realtime, polling fallback, registro de logs de som e controle de visibilidade.
- `src/routes/tickets/new.tsx`: Implementação da regra de bloqueio por avaliação pendente e mensagens de erro amigáveis.
- `src/routes/tickets/$ticketId.tsx`: Adição do painel de avaliação fixa quando o chamado está resolvido/fechado para o titular.
- `src/hooks/use-notification-system.ts`: Ajuste nas configurações de som (removido som contínuo por padrão).
- `src/integrations/supabase/types.ts`: Atualizado automaticamente após migração.

## Banco de Dados
### Tabelas
- `notification_logs`: Registro de auditoria para criação, entrega e reprodução de sons.

### Migrações
- Adição de colunas `last_notification_seen_at` e `last_notification_sound_at` em `profiles`.
- Adição de `event_key` em `in_app_notifications` para idempotência.
- Trigger `tr_generate_notification_event_key` para garantir chaves únicas.
- Feature flags na tabela `app_settings`.

## Feature Flags
- `VITE_ENABLE_TICKET_SOUND_NOTIFICATIONS`: Habilita/desabilita sons de chamados.
- `VITE_REQUIRE_RATING_BEFORE_NEW_TICKET`: Habilita/desabilita bloqueio de novos chamados por falta de avaliação.

## Testes Realizados
1. Abertura de chamado pelo Solicitante -> Admin (cpd@facom.com.br) recebe som e alerta.
2. Resposta do Admin -> Solicitante recebe som e alerta.
3. Tentativa de novo chamado com avaliação pendente -> Bloqueio exibido com link para avaliação.
4. Realização da avaliação -> Liberação imediata do botão "Enviar Chamado".
5. F5/Recarga da página -> Som não repete para notificações já processadas (idempotência via `event_key`).

## Rollback
Para desativar as funcionalidades sem remover código:
1. Definir `VITE_ENABLE_TICKET_SOUND_NOTIFICATIONS` como `false` em `app_settings`.
2. Definir `VITE_REQUIRE_RATING_BEFORE_NEW_TICKET` como `false` em `app_settings`.
