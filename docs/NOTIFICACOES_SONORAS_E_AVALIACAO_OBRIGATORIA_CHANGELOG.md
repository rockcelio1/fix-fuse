# Changelog - Notificações e Avaliações

## [2026-06-11]
### Adicionado
- Notificação sonora (som único) para novos chamados e interações.
- Notificação visual persistente no topo da tela para novos alertas.
- Bloqueio de novos chamados se houver chamado resolvido/fechado sem avaliação.
- Painel de avaliação integrado diretamente na página de detalhes do chamado resolvido.
- Sistema de logs de notificação para auditoria de sons emitidos.
- Feature flags para controle administrativo das novas regras.
- Idempotência de notificações via `event_key` para evitar sons duplicados.
- Polling fallback de 15 segundos para redundância do Realtime.

### Alterado
- `NotificationBell` agora monitora eventos de tickets globais para o administrador CPD.
- O botão "Enviar Chamado" é desabilitado e renomeado se houver avaliação pendente.
- Notificações agora registram o timestamp de visualização no perfil do usuário.
