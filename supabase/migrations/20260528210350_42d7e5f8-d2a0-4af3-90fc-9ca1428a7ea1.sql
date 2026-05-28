DROP VIEW IF EXISTS public.email_queue CASCADE;
DROP VIEW IF EXISTS public.email_queue_all CASCADE;

CREATE OR REPLACE VIEW public.email_queue AS
SELECT 
    q.msg_id as id,
    'transactional_emails' as queue_name,
    q.message->>'to' as email_to,
    q.message->>'subject' as subject,
    q.message->>'html' as html_content,
    q.message->>'text' as text_content,
    'pending' as status,
    q.read_ct as attempts,
    NULL::text as error_message,
    'lovable_emails' as provider,
    q.enqueued_at as created_at,
    NULL::timestamptz as sent_at
FROM pgmq.q_transactional_emails q;

CREATE OR REPLACE VIEW public.email_queue_all AS
SELECT * FROM public.email_queue
UNION ALL
SELECT 
    q.msg_id as id,
    'auth_emails' as queue_name,
    q.message->>'to' as email_to,
    q.message->>'subject' as subject,
    q.message->>'html' as html_content,
    q.message->>'text' as text_content,
    'pending' as status,
    q.read_ct as attempts,
    NULL::text as error_message,
    'lovable_emails' as provider,
    q.enqueued_at as created_at,
    NULL::timestamptz as sent_at
FROM pgmq.q_auth_emails q;

GRANT SELECT ON public.email_queue TO authenticated, service_role;
GRANT SELECT ON public.email_queue_all TO authenticated, service_role;
