import * as React from 'npm:react@18.3.1'
import { renderAsync } from 'npm:@react-email/components@0.0.22'
import { parseEmailWebhookPayload } from 'npm:@lovable.dev/email-js'
import { WebhookError, verifyWebhookRequest } from 'npm:@lovable.dev/webhooks-js'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { VerificationCodeEmail } from '../_shared/email-templates/verification-code.tsx'
import { TransactionalEmail } from '../_shared/email-templates/transactional.tsx'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-lovable-signature, x-lovable-timestamp, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
}

// Configuration
const SITE_NAME = "FACOM Service Desk"
const SENDER_DOMAIN = "notify.chamado.facom.com.br"
const FROM_DOMAIN = "chamado.facom.com.br"

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  const apiKey = Deno.env.get('LOVABLE_API_KEY')
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'Missing API Key' }), { status: 500 })
  }

  try {
    const verified = await verifyWebhookRequest({
      req,
      secret: apiKey,
      parser: parseEmailWebhookPayload,
    })
    
    const payload = verified.payload
    const emailType = payload.data.action_type
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    // Find user name if possible
    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name, first_name')
      .eq('email', payload.data.email)
      .maybeSingle()
    
    const userName = profile?.full_name || profile?.first_name || payload.data.email.split('@')[0]

    let html, text, subject
    
    if (emailType === 'signup' || emailType === 'recovery') {
      subject = emailType === 'signup' 
        ? 'Código de confirmação - FACOM Service Desk'
        : 'Recuperação de senha - FACOM Service Desk'
      
      const props = {
        siteName: SITE_NAME,
        userName,
        code: payload.data.token || '000000',
        type: emailType as 'signup' | 'recovery'
      }
      html = await renderAsync(React.createElement(VerificationCodeEmail, props))
      text = await renderAsync(React.createElement(VerificationCodeEmail, props), { plainText: true })
    } else {
      // Fallback for other auth types
      return new Response(JSON.stringify({ skipped: true, reason: 'unsupported_type' }))
    }

    const messageId = crypto.randomUUID()
    
    await supabase.from('email_send_log').insert({
      message_id: messageId,
      template_name: emailType,
      recipient_email: payload.data.email,
      email_to: payload.data.email,
      subject,
      status: 'pending',
      provider: 'lovable_emails',
      context: 'auth'
    })

    await supabase.rpc('enqueue_email', {
      queue_name: 'auth_emails',
      payload: {
        run_id: payload.run_id,
        message_id: messageId,
        to: payload.data.email,
        from: `${SITE_NAME} <noreply@${FROM_DOMAIN}>`,
        sender_domain: SENDER_DOMAIN,
        subject,
        html,
        text,
        purpose: 'transactional',
        label: emailType,
        queued_at: new Date().toISOString(),
      },
    })

    return new Response(JSON.stringify({ success: true, queued: true }))
  } catch (error) {
    console.error('Auth hook error:', error)
    return new Response(JSON.stringify({ error: error.message }), { status: 400 })
  }
})
