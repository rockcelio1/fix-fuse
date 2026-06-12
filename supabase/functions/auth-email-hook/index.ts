import { parseEmailWebhookPayload } from 'npm:@lovable.dev/email-js'
import { WebhookError, verifyWebhookRequest } from 'npm:@lovable.dev/webhooks-js'
import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-lovable-signature, x-lovable-timestamp, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
}

const EMAIL_SUBJECTS: Record<string, string> = {
  signup: 'Código de confirmação - Sistema de chamados FACOM',
  invite: "Você foi convidado - Sistema de chamados FACOM",
  magiclink: 'Seu link de acesso - Sistema de chamados FACOM',
  recovery: 'Recuperação de senha - Sistema de chamados FACOM',
  email_change: 'Confirmação de alteração de e-mail - Sistema de chamados FACOM',
  reauthentication: 'Seu código de verificação - Sistema de chamados FACOM',
  welcome: 'Bem-vindo ao Sistema de chamados FACOM',
}

// Configuration
const SITE_NAME = "fix-fuse"
const SENDER_DOMAIN = "notify.chamado.facom.com.br"
const ROOT_DOMAIN = "chamado.facom.com.br"
const FROM_DOMAIN = "notify.chamado.facom.com.br" // Domain shown in From address (may be root or sender subdomain)

// Sample data for preview mode ONLY (not used in actual email sending).
// URLs are baked in at scaffold time from the project's real data.
// The sample email uses a fixed placeholder (RFC 6761 .test TLD) so the Go backend
// can always find-and-replace it with the actual recipient when sending test emails,
// even if the project's domain has changed since the template was scaffolded.
const SAMPLE_PROJECT_URL = "https://fix-fuse.lovable.app"
const SAMPLE_EMAIL = "user@example.test"
const SAMPLE_DATA: Record<string, object> = {
  signup: {
    siteName: SITE_NAME,
    siteUrl: SAMPLE_PROJECT_URL,
    recipient: SAMPLE_EMAIL,
    confirmationUrl: SAMPLE_PROJECT_URL,
  },
  magiclink: {
    siteName: SITE_NAME,
    confirmationUrl: SAMPLE_PROJECT_URL,
  },
  recovery: {
    siteName: SITE_NAME,
    confirmationUrl: SAMPLE_PROJECT_URL,
  },
  invite: {
    siteName: SITE_NAME,
    siteUrl: SAMPLE_PROJECT_URL,
    confirmationUrl: SAMPLE_PROJECT_URL,
  },
  email_change: {
    siteName: SITE_NAME,
    oldEmail: SAMPLE_EMAIL,
    email: SAMPLE_EMAIL,
    newEmail: SAMPLE_EMAIL,
    confirmationUrl: SAMPLE_PROJECT_URL,
  },
  reauthentication: {
    token: '123456',
  },
}

// Preview endpoint handler - returns rendered HTML without sending email
async function handlePreview(req: Request): Promise<Response> {
  const previewCorsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, content-type',
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: previewCorsHeaders })
  }

  const apiKey = Deno.env.get('LOVABLE_API_KEY')
  const authHeader = req.headers.get('Authorization')

  if (!apiKey || authHeader !== `Bearer ${apiKey}`) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...previewCorsHeaders, 'Content-Type': 'application/json' },
    })
  }

  let type: string
  try {
    const body = await req.json()
    type = body.type
  } catch (error) {
    return new Response(JSON.stringify({ error: 'Invalid JSON in request body' }), {
      status: 400,
      headers: { ...previewCorsHeaders, 'Content-Type': 'application/json' },
    })
  }

  if (!EMAIL_SUBJECTS[type]) {
    return new Response(JSON.stringify({ error: `Unknown email type: ${type}` }), {
      status: 400,
      headers: { ...previewCorsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const sampleData = SAMPLE_DATA[type] || {}
  const html = buildHookEmailHtml(type, sampleData)

  return new Response(html, {
    status: 200,
    headers: { ...previewCorsHeaders, 'Content-Type': 'text/html; charset=utf-8' },
  })
}

// Webhook handler - verifies signature and sends email
async function handleWebhook(req: Request): Promise<Response> {
  const apiKey = Deno.env.get('LOVABLE_API_KEY')

  if (!apiKey) {
    console.error('LOVABLE_API_KEY not configured')
    return new Response(
      JSON.stringify({ error: 'Server configuration error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }

  // Verify signature + timestamp, then parse payload.
  let payload: any
  let run_id = ''
  try {
    const verified = await verifyWebhookRequest({
      req,
      secret: apiKey,
      parser: parseEmailWebhookPayload,
    })
    payload = verified.payload
    run_id = payload.run_id
  } catch (error) {
    if (error instanceof WebhookError) {
      switch (error.code) {
        case 'invalid_signature':
        case 'missing_timestamp':
        case 'invalid_timestamp':
        case 'stale_timestamp':
          console.error('Invalid webhook signature', { error: error.message })
          return new Response(JSON.stringify({ error: 'Invalid signature' }), {
            status: 401,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          })
        case 'invalid_payload':
        case 'invalid_json':
          console.error('Invalid webhook payload', { error: error.message })
          return new Response(
            JSON.stringify({ error: 'Invalid webhook payload' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
      }
    }

    console.error('Webhook verification failed', { error })
    return new Response(
      JSON.stringify({ error: 'Invalid webhook payload' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }

  if (!run_id) {
    console.error('Webhook payload missing run_id')
    return new Response(
      JSON.stringify({ error: 'Invalid webhook payload' }),
      {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    )
  }

  if (payload.version !== '1') {
    console.error('Unsupported payload version', { version: payload.version, run_id })
    return new Response(
      JSON.stringify({ error: `Unsupported payload version: ${payload.version}` }),
      {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    )
  }

  // The email action type is in payload.data.action_type (e.g., "signup", "recovery")
  // payload.type is the hook event type ("auth")
  const emailType = payload.data.action_type
  const logTemplateName = {
    signup: 'confirmacao_cadastro',
    welcome: 'boas_vindas',
    recovery: 'recuperacao_senha'
  }[emailType] || emailType;

  console.log('Received auth event', { emailType, logTemplateName, email: payload.data.email, run_id })

  if (!EMAIL_SUBJECTS[emailType]) {
    console.error('Unknown email type', { emailType, run_id })
    return new Response(
      JSON.stringify({ error: `Unknown email type: ${emailType}` }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }

  // Build template props from payload.data (HookData structure)
  const templateProps = {
    siteName: SITE_NAME,
    siteUrl: `https://${ROOT_DOMAIN}`,
    recipient: payload.data.email,
    confirmationUrl: payload.data.url,
    token: payload.data.token,
    code: payload.data.token, // Map token to code for my templates
    email: payload.data.email,
    oldEmail: payload.data.old_email,
    newEmail: payload.data.new_email,
    name: payload.data.email?.split('@')[0] || 'usuário',
  }

  const html = buildHookEmailHtml(emailType, templateProps)
  const text = buildHookEmailText(emailType, templateProps)

  // Enqueue email for async processing by the dispatcher (process-email-queue).
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )

  const messageId = crypto.randomUUID()

  const { error: enqueueError } = await supabase.rpc('enqueue_email', {
    queue_name: 'auth_emails',
    payload: {
      run_id,
      message_id: messageId,
      to: payload.data.email,
      from: `CHAMADOS FACOM <noreply@${FROM_DOMAIN}>`,
      sender_domain: SENDER_DOMAIN,
      subject: EMAIL_SUBJECTS[emailType] || 'Notification',
      html,
      text,
      purpose: 'transactional',
      label: logTemplateName,
      queued_at: new Date().toISOString(),
    },
  });

  if (enqueueError) {
    console.error('Failed to enqueue auth email', { error: enqueueError, run_id, emailType })
    await supabase.from('email_send_logs').insert({
      template_name: logTemplateName,
      email_to: payload.data.email,
      status: 'failed',
      error_message: 'Failed to enqueue email',
      subject: EMAIL_SUBJECTS[emailType] || 'Notification',
      provider: 'lovable_emails'
    })
    return new Response(JSON.stringify({ error: 'Failed to enqueue email' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  console.log('Auth event processed', { emailType, email: payload.data.email, run_id })

  return new Response(
    JSON.stringify({ success: true, queued: true }),
    { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  )
}

function buildHookEmailHtml(type: string, props: Record<string, any>) {
  const name = escapeHtml(String(props.name || props.recipient?.split('@')[0] || 'usuário'))
  const code = escapeHtml(String(props.code || props.token || '').trim())
  const url = escapeHtml(String(props.confirmationUrl || props.siteUrl || `https://${ROOT_DOMAIN}`))
  const isRecovery = type === 'recovery'
  const isSignup = type === 'signup'
  const title = isRecovery ? 'Recuperação de senha' : isSignup ? 'Código de confirmação' : EMAIL_SUBJECTS[type] || 'CHAMADOS FACOM'
  const instruction = isRecovery
    ? (code ? 'Use o código abaixo para criar uma nova senha:' : 'Use o link seguro abaixo para criar uma nova senha:')
    : isSignup
      ? 'Use o código abaixo para confirmar seu cadastro:'
      : 'Acesse o sistema para concluir esta ação:'

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"></head><body style="margin:0;padding:0;background-color:#ffffff;color:#111827;"><div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111827;background-color:#ffffff;"><h1 style="margin:0 0 16px;color:#0f172a;">CHAMADOS FACOM</h1><p style="font-size:16px;line-height:1.5;margin:0 0 10px;">Olá, ${name}.</p><p style="font-size:16px;line-height:1.5;margin:0 0 10px;">${title}</p><p style="font-size:16px;line-height:1.5;margin:0 0 10px;">${instruction}</p>${code ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0;border-collapse:collapse;"><tr><td align="center" bgcolor="#ffffff" style="background-color:#ffffff;border:2px solid #2563eb;border-radius:12px;padding:20px;color:#2563eb !important;font-family:'Courier New',monospace;font-size:36px;font-weight:700;letter-spacing:10px;line-height:1.2;"><span style="color:#2563eb !important;font-family:'Courier New',monospace;font-size:36px;font-weight:700;letter-spacing:10px;">${code}</span></td></tr></table><p style="text-align:center;font-size:16px;color:#111827;">Código: <strong style="color:#111827;font-family:'Courier New',monospace;">${code}</strong></p>` : `<p style="text-align:center;margin:24px 0;"><a href="${url}" style="background-color:#2563eb;border-radius:8px;color:#ffffff;display:inline-block;font-weight:bold;padding:12px 20px;text-decoration:none;">Continuar</a></p>`}<p style="font-size:16px;line-height:1.5;margin:0 0 10px;">Este acesso expira em 15 minutos.</p><p style="font-size:16px;line-height:1.5;margin:0 0 10px;">Se você não solicitou esta mensagem, ignore este e-mail.</p><hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;"><p style="font-size:13px;color:#64748b;line-height:1.5;margin:0;">Atenciosamente,<br><strong>FACOM F de Almeida Construções LTDA</strong><br>Service Desk / Tecnologia da Informação</p></div></body></html>`
}

function buildHookEmailText(type: string, props: Record<string, any>) {
  const name = String(props.name || props.recipient?.split('@')[0] || 'usuário')
  const code = String(props.code || props.token || '').trim()
  const url = String(props.confirmationUrl || props.siteUrl || `https://${ROOT_DOMAIN}`)
  const title = type === 'recovery' ? 'Recuperação de senha' : type === 'signup' ? 'Código de confirmação' : EMAIL_SUBJECTS[type] || 'CHAMADOS FACOM'
  return `CHAMADOS FACOM\n\nOlá, ${name}.\n${title}\n\n${code ? `Código: ${code}` : `Link: ${url}`}\n\nEste acesso expira em 15 minutos.\nSe você não solicitou esta mensagem, ignore este e-mail.`
}

function escapeHtml(value: string) {
  return value.replace(/[&<>'"]/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;',
  }[char] || char))
}

Deno.serve(async (req) => {
  const url = new URL(req.url)

  // Handle CORS preflight for main endpoint
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  // Route to preview handler for /preview path
  if (url.pathname.endsWith('/preview')) {
    return handlePreview(req)
  }

  // Main webhook handler
  try {
    return await handleWebhook(req)
  } catch (error) {
    console.error('Webhook handler error:', error)
    const message = error instanceof Error ? error.message : 'Unknown error'
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
