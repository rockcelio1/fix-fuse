import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { requireCronAuth } from '../_shared/cron-auth.ts'

const BATCH_SIZE = 50
const BACKOFF_MINUTES = [1, 5, 15, 60, 240] // exponential

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const denied = await requireCronAuth(req, corsHeaders)
  if (denied) return denied



  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const supabase = createClient(supabaseUrl, serviceKey)

  let body: any = {}
  try {
    body = await req.json()
  } catch {
    /* empty body acceptable for cron */
  }
  const force = !!body?.force

  try {
    // Respect global pause flag set from the Notification Monitor
    const { data: pauseRow } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'notification_processing_paused')
      .maybeSingle()
    const isPaused = !!(pauseRow?.value as any)?.paused
    if (isPaused) {
      return new Response(
        JSON.stringify({ ok: true, paused: true, processed: 0, succeeded: 0, failed: 0, scanned: 0, message: 'Processamento pausado pelo administrador' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }
    // Fetch pending/retrying/failed items ready for retry
    const nowIso = new Date().toISOString()
    let query = supabase
      .from('notification_delivery_queue')
      .select('*')
      .in('status', ['pending', 'retrying', 'failed'])
      .lt('attempts', 5)
      .order('created_at', { ascending: true })
      .limit(BATCH_SIZE)

    if (!force) {
      query = query.or(`next_retry_at.is.null,next_retry_at.lte.${nowIso}`)
    }

    const { data: items, error } = await query
    if (error) throw error

    let processed = 0
    let succeeded = 0
    let failed = 0

    for (const item of items || []) {
      processed++
      try {
        // Mark as retrying
        await supabase
          .from('notification_delivery_queue')
          .update({ status: 'retrying', updated_at: nowIso })
          .eq('id', item.id)

        // Ensure the in_app_notifications row exists for the recipient
        // Find the user by recipient_email
        const { data: profile } = await supabase
          .from('profiles')
          .select('id')
          .eq('email', item.recipient_email)
          .maybeSingle()

        if (!profile?.id) {
          await supabase
            .from('notification_delivery_queue')
            .update({
              status: 'failed',
              attempts: (item.attempts || 0) + 1,
              last_error: 'Destinatário não encontrado em profiles',
              updated_at: nowIso,
            })
            .eq('id', item.id)
          failed++
          continue
        }

        const payload = item.payload || {}
        const title = payload.title || `Notificação: ${item.notification_type}`
        const content = payload.content || payload.body || ''
        const link = payload.link || (item.ticket_id ? `/chamados/${item.ticket_id}` : null)

        // Insert (idempotent via event_key dedup in main flow; here we just re-mirror)
        const { error: insErr } = await supabase.from('in_app_notifications').insert({
          user_id: profile.id,
          title,
          content,
          type_id: item.notification_type,
          related_id: item.ticket_id || item.report_id || null,
        } as any)

        if (insErr && !insErr.message?.includes('duplicate')) {
          throw insErr
        }

        await supabase
          .from('notification_delivery_queue')
          .update({
            status: 'sent',
            attempts: (item.attempts || 0) + 1,
            last_error: null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', item.id)
        succeeded++
      } catch (err: any) {
        const attempts = (item.attempts || 0) + 1
        const max = item.max_attempts || 5
        const giveUp = attempts >= max
        const backoff = BACKOFF_MINUTES[Math.min(attempts - 1, BACKOFF_MINUTES.length - 1)] || 60
        const nextRetry = new Date(Date.now() + backoff * 60 * 1000).toISOString()

        await supabase
          .from('notification_delivery_queue')
          .update({
            status: giveUp ? 'failed' : 'retrying',
            attempts,
            last_error: String(err?.message || err).slice(0, 500),
            next_retry_at: giveUp ? null : nextRetry,
            updated_at: new Date().toISOString(),
          })
          .eq('id', item.id)
        failed++
      }
    }

    return new Response(
      JSON.stringify({ ok: true, processed, succeeded, failed, scanned: items?.length || 0 }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  } catch (e: any) {
    return new Response(JSON.stringify({ ok: false, error: String(e?.message || e) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
