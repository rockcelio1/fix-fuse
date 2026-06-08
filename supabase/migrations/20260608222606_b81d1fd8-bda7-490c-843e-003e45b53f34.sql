
-- Consolidate DELETE policy on storage.objects for ticket-attachments: staff only
DROP POLICY IF EXISTS "ticket_attachments_delete_own_or_admin" ON storage.objects;

-- Relax realtime.messages so authenticated users can use Broadcast/Presence channels.
-- Database-change subscriptions remain governed by per-table RLS policies.
DROP POLICY IF EXISTS "realtime_admin_only_broadcast" ON realtime.messages;

CREATE POLICY "realtime_authenticated_can_use_channels"
ON realtime.messages
FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "realtime_authenticated_can_publish"
ON realtime.messages
FOR INSERT
TO authenticated
WITH CHECK (true);
