# NOTIFICATION UI CHANGELOG

## [Unreleased] - 2026-06-10

### Added
- Feature Flag `VITE_USE_NEW_NOTIFICATION_UI=true` (initial setup).
- Base structure for `SystemNotification` UI component.
- `notificationUIService` for central management.
- `useNotification` custom hook.
- Implementation of Etapa 1 in `Saúde do Banco -> Backups`.

### Changed
- Integrated new notification system with existing backup flow as a preview.
- Preserved existing `sonner` and `toast` logic as fallback.
