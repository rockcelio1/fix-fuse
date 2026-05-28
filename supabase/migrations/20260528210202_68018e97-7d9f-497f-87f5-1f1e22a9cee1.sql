-- Create a view for easier monitoring of the email queue
CREATE OR REPLACE VIEW public.email_queue AS
SELECT 
    msg_id as id,
    'transactional_emails' as queue_name,
    message->>'to' as email_to,
    message->>'subject' as subject,
    message->>'text' as text_content,
    message->>'html' as html_content,
    read_ct as attempts,
    enqueued_at as created_at,
    vt as next_retry_at
FROM pgmq.q_transactional_emails;

-- Grant access to the view
GRANT SELECT ON public.email_queue TO service_role;
GRANT SELECT ON public.email_queue TO authenticated;
