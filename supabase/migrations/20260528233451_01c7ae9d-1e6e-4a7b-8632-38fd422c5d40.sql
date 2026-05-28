-- Migrate existing logs
INSERT INTO public.email_send_log (
    recipient_email,
    subject,
    context,
    related_user_id,
    related_ticket_id,
    status,
    error_message,
    sent_at,
    created_at,
    template_name
)
SELECT 
    email_to,
    subject,
    context,
    related_user_id,
    related_ticket_id,
    status,
    error_message,
    sent_at,
    created_at,
    COALESCE(context, 'legacy')
FROM public.email_send_logs;

-- Drop the old table
DROP TABLE public.email_send_logs;
