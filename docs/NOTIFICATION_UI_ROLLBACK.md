# NOTIFICATION UI ROLLBACK GUIDE

## Overview
This document describes how to revert the notification system to its original state if issues are encountered.

## Rollback via Feature Flag
The new UI is controlled by an environment variable. To disable it:

1. Locate the configuration where environment variables are set.
2. Set `VITE_USE_NEW_NOTIFICATION_UI=false`.
3. Restart/Rebuild the application.

The system will automatically fallback to the original `sonner`/`toast` notifications.

## Manual Code Reversion
If a hard rollback is needed:
1. Revert changes in `src/routes/admin.database-health.tsx`.
2. Delete the following files:
   - `src/components/ui/SystemNotification.tsx`
   - `src/services/notificationUIService.ts`
   - `src/hooks/useNotification.ts`
