import { sendLovableEmail } from 'npm:@lovable.dev/email-js'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { requireCronAuth } from '../_shared/cron-auth.ts'

const MAX_RETRIES = 5
const BATCH_SIZE = 20
const SEND_DELAY_MS = 200

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function isRateLimited(error: unknown): boolean {
  if (error && typeof error === 'object' && 'status' in error) {
    return (error as { status: number }).status === 429
  }
  return error instanceof Error && error.message.includes('429')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const denied = await requireCronAuth(req, corsHeaders)
  if (denied) return denied

  const apiKey = Deno.env.get('LOVABLE_API_KEY')
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

  if (!apiKey || !supabaseUrl || !supabaseServiceKey) {
    return new Response(JSON.stringify({ error: 'Missing configuration' }), { status: 500 })
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey)

  // 1. Check global rate limit cooldown
  const { data: state } = await supabase.from('email_send_state').select('retry_after_until').single();
  if (state?.retry_after_until && new Date(state.retry_after_until) > new Date()) {
    return new Response(JSON.stringify({ skipped: true, reason: 'rate_limited_cooldown' }))
  }

  // 2. Fetch items from our email_queue
  const { data: queueItems, error: queueError } = await supabase
    .from('email_queue')
    .select('*')
    .in('status', ['pending', 'queued', 'rate_limited'])
    .lte('next_retry_at', new Date().toISOString())
    .order('created_at', { ascending: true })
    .limit(BATCH_SIZE);

  if (queueError || !queueItems?.length) {
    return new Response(JSON.stringify({ processed: 0, reason: 'queue_empty' }))
  }

  let processedCount = 0;

  for (const item of queueItems) {
    try {
      await supabase.from('email_queue').update({ status: 'sending', attempts: (item.attempts || 0) + 1 }).eq('id', item.id);

      const senderDomain = "notify.chamado.facom.com.br";
      const from = `FACOM Service Desk <noreply@${senderDomain}>`;

      await sendLovableEmail(
        {
          to: item.recipient_email,
          from: from,
          sender_domain: senderDomain,
          subject: item.subject,
          html: item.payload?.html || `<div>${item.payload?.content || ''}</div>`,
          text: item.payload?.text || item.payload?.content || '',
          purpose: 'transactional',
          label: item.template_name,
        },
        { apiKey }
      )

      // Success
      await supabase.from('email_queue').update({ status: 'sent', sent_at: new Date().toISOString() }).eq('id', item.id);
      
      // Update the log associated with this send (if any)
      await supabase.from('email_send_logs')
        .update({ status: 'sent', sent_at: new Date().toISOString() })
        .eq('recipient_email', item.recipient_email)
        .eq('subject', item.subject)
        .eq('status', 'rate_limited');

      processedCount++;
      await new Promise(r => setTimeout(r, SEND_DELAY_MS));

    } catch (error) {
      console.error(`[process-email-queue] Error sending email ${item.id}:`, error);
      
      if (isRateLimited(error)) {
        // Update global state
        await supabase.from('email_send_state').update({
          retry_after_until: new Date(Date.now() + 60 * 60 * 1000).toISOString(), // 1 hour cooldown
          updated_at: new Date().toISOString()
        }).eq('id', 1);

        await supabase.from('email_queue').update({ 
          status: 'rate_limited', 
          next_retry_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          last_error: '429 Rate Limit Reached'
        }).eq('id', item.id);
        
        break; // Stop batch
      } else {
        const isPermanent = item.attempts >= (item.max_attempts || 5);
        await supabase.from('email_queue').update({ 
          status: isPermanent ? 'failed' : 'queued',
          next_retry_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          last_error: String(error)
        }).eq('id', item.id);
      }
    }
  }

  return new Response(JSON.stringify({ processed: processedCount }))
})
