UPDATE public.system_notification_templates
SET body_html = REPLACE(
  body_html,
  'https://chamado.facom.com.br/tickets/{{ticket_id}}',
  '{{ticket_url}}'
)
WHERE body_html LIKE '%https://chamado.facom.com.br/tickets/{{ticket_id}}%';