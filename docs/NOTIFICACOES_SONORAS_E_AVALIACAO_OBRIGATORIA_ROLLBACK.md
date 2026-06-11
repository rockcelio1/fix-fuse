# Plano de Rollback

## Opção 1: Via Feature Flags (Recomendado)
Acesse o banco de dados ou a interface de configurações administrativas (se disponível) e altere na tabela `app_settings`:
- `VITE_REQUIRE_RATING_BEFORE_NEW_TICKET` -> `false`
- `VITE_ENABLE_TICKET_SOUND_NOTIFICATIONS` -> `false`

Isso desativará as regras de negócio sem necessidade de deploy.

## Opção 2: Reversão de Código
Reverter os commits relacionados a esta entrega.
Principais componentes a observar:
- `src/components/NotificationBell.tsx`
- `src/routes/tickets/new.tsx`
- `src/routes/tickets/$ticketId.tsx`

## Opção 3: Limpeza de Banco (Opcional)
Se desejar remover as colunas adicionadas:
```sql
ALTER TABLE public.profiles DROP COLUMN last_notification_seen_at;
ALTER TABLE public.profiles DROP COLUMN last_notification_sound_at;
ALTER TABLE public.in_app_notifications DROP COLUMN event_key;
DROP TABLE public.notification_logs;
```
