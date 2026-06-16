import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4"

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function htmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // ===== AUTHENTICATION GUARD =====
    // Reject unauthenticated callers to prevent abuse as open email relay
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const token = authHeader.replace('Bearer ', '')

    // Allow service_role to call directly (for internal jobs)
    const isServiceRole = token === SUPABASE_SERVICE_ROLE_KEY

    const authClient = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
      global: { headers: { Authorization: authHeader } },
    })

    let callerUserId: string | null = null

    if (!isServiceRole) {
      const { data: claimsData, error: claimsError } = await authClient.auth.getClaims(token)
      if (claimsError || !claimsData?.claims) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      callerUserId = claimsData.claims.sub as string

      // Permitir staff sempre; usuários comuns somente para templates relacionados a chamados.
      const supabaseAdmin = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!)
      const { data: roleRows } = await supabaseAdmin
        .from('user_roles')
        .select('role')
        .eq('user_id', callerUserId)

      const roles = (roleRows || []).map((r: any) => r.role)
      const isStaff = roles.some((r) => ['administrador', 'coordenador', 'tecnico'].includes(r))

      const peekBody = await req.clone().json().catch(() => ({})) as any
      const ticketTemplates = new Set([
        'new-ticket', 'ticket-updated', 'ticket-resolved',
        'ticket-assigned', 'ticket-reopened', 'ticket-comment',
        'ticket-comment-to-admin', 'ticket-comment-to-user', 'ticket-evaluation',
      ])
      const isTicketTemplate = ticketTemplates.has(peekBody?.templateName)

      if (!isStaff && !isTicketTemplate) {
        return new Response(JSON.stringify({ error: 'Forbidden: staff role required' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
    }
    // ===== END AUTH GUARD =====

    const { to, cc, subject, templateName, payload, fromName, fromEmail, provider, idempotencyKey } = await req.json()

    if (!to || !subject) {
      throw new Error('Destinatário e assunto são obrigatórios')
    }

    // Normaliza/dedup CC: aceita string ou array, remove o destinatário principal e duplicatas
    const toLower = String(to).toLowerCase().trim()
    const ccRaw: string[] = Array.isArray(cc) ? cc : (cc ? [cc] : [])
    const ccList = Array.from(new Set(
      ccRaw
        .map((e) => String(e).toLowerCase().trim())
        .filter((e) => e && e !== toLower && /.+@.+\..+/.test(e))
    ))

    const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!)

    let finalApiKey = RESEND_API_KEY
    const { data: providerSettings } = await supabase
      .from('external_settings')
      .select('key_value')
      .eq('key_name', 'active_provider')
      .maybeSingle()
    const activeProvider = provider || providerSettings?.key_value || 'lovable'
    if (activeProvider === 'resend') {
      const { data: apiSettings } = await supabase
        .from('external_settings')
        .select('key_value')
        .eq('key_name', 'api_key')
        .maybeSingle()
      if (apiSettings?.key_value) finalApiKey = apiSettings.key_value
    }

    let htmlContent = `<div><h1>${subject}</h1><p>Template: ${templateName}</p><pre>${JSON.stringify(payload, null, 2)}</pre></div>`
    
    if (templateName === 'test-email') {
      htmlContent = `
        <div style="font-family: sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 8px;">
          <h2 style="color: #004a8d;">Teste de Configuração - FACOM</h2>
          <p>Este é um e-mail de teste enviado para validar a integração com o Resend.</p>
          <p><strong>Destinatário:</strong> ${to}</p>
          <p><strong>Data/Hora:</strong> ${new Date().toLocaleString('pt-BR')}</p>
          <hr />
          <p style="font-size: 12px; color: #666;">Enviado por appEmailService via Resend.</p>
        </div>
      `
    } else if (templateName === 'new-ticket') {
       htmlContent = `
        <div style="font-family: sans-serif; padding: 20px;">
          <h2 style="color: #004a8d;">Novo Chamado Aberto: #${payload.ticketId}</h2>
          <p>Olá, ${payload.userName}.</p>
          <p>Um novo chamado foi registrado no sistema:</p>
          <p><strong>Título:</strong> ${payload.title}</p>
          <p><strong>Prioridade:</strong> ${payload.priority}</p>
          <p><a href="${payload.link}">Clique aqui para visualizar</a></p>
        </div>
      `
    } else if (templateName === 'ticket-updated') {
       htmlContent = `
        <div style="font-family: sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 8px;">
          <h2 style="color: #004a8d;">Atualização no Chamado: #${payload.ticketNumber}</h2>
          <p>Olá,</p>
          <p>Houve uma nova movimentação no seu chamado <strong>"${payload.title}"</strong>:</p>
          <div style="background-color: #f9f9f9; padding: 15px; border-left: 4px solid #004a8d; margin: 20px 0;">
            <p><strong>Status:</strong> ${payload.status}</p>
            <p>${payload.message}</p>
          </div>
          <p><a href="${payload.link}" style="display: inline-block; padding: 10px 20px; background-color: #004a8d; color: white; text-decoration: none; border-radius: 5px;">Visualizar Chamado</a></p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
          <p style="font-size: 12px; color: #666;">Sistema de chamados FACOM - Sistema de Chamados</p>
        </div>
      `
    } else if (templateName === 'ticket-resolved') {
       htmlContent = `
        <div style="font-family: sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 8px;">
          <h2 style="color: #28a745;">Chamado Resolvido: #${payload.ticketNumber}</h2>
          <p>Olá,</p>
          <p>Seu chamado <strong>"${payload.title}"</strong> foi marcado como resolvido pelo administrador.</p>
          <div style="background-color: #f4fbf6; padding: 15px; border-left: 4px solid #28a745; margin: 20px 0;">
            <p><strong>Resolução Técnica:</strong></p>
            <p style="white-space: pre-wrap;">${payload.solution}</p>
          </div>
          <p><strong>Importante:</strong> Por favor, verifique se o problema foi efetivamente sanado.</p>
          <p><a href="${payload.link}" style="display: inline-block; padding: 10px 20px; background-color: #28a745; color: white; text-decoration: none; border-radius: 5px;">Avaliar e Confirmar Resolução</a></p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
          <p style="font-size: 12px; color: #666;">Sistema de chamados FACOM - Por favor, não responda a este e-mail.</p>
        </div>
      `
    } else if (templateName === 'ticket-comment' || templateName === 'ticket-comment-to-admin' || templateName === 'ticket-comment-to-user') {
      const escape = (s: any) => (s ?? '').toString().replace(/[&<>"']/g, (c: string) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c] as string));
      const who = escape(payload.authorName || 'Usuário');
      const ticketNum = escape(payload.ticketNumber || payload.ticketId || '');
      const status = escape(payload.status || '');
      const priority = escape(payload.priority || '');
      const requester = escape(payload.requesterName || '');
      const fmtDate = (d: any) => {
        if (!d) return '';
        try { return new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }); } catch { return String(d); }
      };
      const history = Array.isArray(payload.history) ? payload.history : [];
      const historyHtml = history.length
        ? history.map((h: any) => `
            <div style="border-bottom:1px solid #eee; padding:10px 0;">
              <div style="font-size:12px;color:#666;">${fmtDate(h.createdAt)} • <strong>${escape(h.authorName || 'Usuário')}</strong>${h.role ? ' (' + escape(h.role) + ')' : ''}</div>
              <div style="white-space:pre-wrap; margin-top:4px;">${escape(h.body || '')}</div>
            </div>`).join('')
        : '<p style="color:#888;font-size:12px;">Sem comentários anteriores.</p>';
      htmlContent = `
        <div style="font-family: sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 8px; max-width:680px;">
          <h2 style="color: #004a8d; margin:0 0 8px;">Novo comentário no chamado #${ticketNum}</h2>
          <p style="margin:4px 0;"><strong>Título:</strong> ${escape(payload.title || '')}</p>
          ${status ? `<p style="margin:4px 0;"><strong>Status:</strong> ${status}</p>` : ''}
          ${priority ? `<p style="margin:4px 0;"><strong>Prioridade:</strong> ${priority}</p>` : ''}
          ${requester ? `<p style="margin:4px 0;"><strong>Solicitante:</strong> ${requester}</p>` : ''}
          <p style="margin:12px 0 4px;"><strong>${who}</strong> adicionou um novo comentário:</p>
          <div style="background-color:#eef5ff; padding:15px; border-left:4px solid #004a8d; margin:8px 0 20px; white-space:pre-wrap;">${escape(payload.message || '')}</div>
          <p><a href="${escape(payload.link)}" style="display:inline-block; padding:10px 20px; background-color:#004a8d; color:white; text-decoration:none; border-radius:5px;">Abrir chamado</a></p>
          <h3 style="margin-top:24px; color:#004a8d; font-size:16px;">Histórico de comentários</h3>
          <div style="background:#fafafa; padding:10px 14px; border-radius:6px;">${historyHtml}</div>
          <hr style="border:none; border-top:1px solid #eee; margin:20px 0;" />
          <p style="font-size:12px; color:#666;">Esta é uma mensagem automática do Sistema de chamados FACOM.</p>
        </div>
      `
    } else if (templateName === 'ticket-evaluation') {
      const esc = (s: any) => (s ?? '').toString().replace(/[&<>"']/g, (c: string) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c] as string));
      const stars = '★'.repeat(Number(payload.rating) || 0) + '☆'.repeat(Math.max(0, 5 - (Number(payload.rating) || 0)));
      const resolved = payload.isResolved ? 'Sim' : 'Não';
      const pending = payload.pendingReason ? `<div style="background:#fff3f3;padding:12px;border-left:4px solid #ef4444;margin:10px 0;white-space:pre-wrap;"><strong>Pendência relatada:</strong><br/>${esc(payload.pendingReason)}</div>` : '';
      htmlContent = `
        <div style="font-family: sans-serif; padding:20px; border:1px solid #eee; border-radius:8px; max-width:680px;">
          <h2 style="color:#004a8d; margin:0 0 8px;">Avaliação registrada — Chamado #${esc(payload.ticketNumber)}</h2>
          <p style="margin:4px 0;"><strong>Título:</strong> ${esc(payload.title)}</p>
          <p style="margin:4px 0;"><strong>Solicitante:</strong> ${esc(payload.requesterName || '')}</p>
          <p style="margin:4px 0;"><strong>Avaliação:</strong> <span style="color:#f5a623;font-size:18px;letter-spacing:2px;">${stars}</span> (${esc(payload.classification || '')})</p>
          <p style="margin:4px 0;"><strong>Resolvido:</strong> ${resolved}</p>
          ${pending}
          <div style="background:#eef5ff;padding:15px;border-left:4px solid #004a8d;margin:10px 0;white-space:pre-wrap;"><strong>Comentário do solicitante:</strong><br/>${esc(payload.feedback || '')}</div>
          <p><a href="${esc(payload.link)}" style="display:inline-block;padding:10px 20px;background:#004a8d;color:#fff;text-decoration:none;border-radius:5px;">Abrir chamado</a></p>
          <hr style="border:none;border-top:1px solid #eee;margin:20px 0;"/>
          <p style="font-size:12px;color:#666;">Mensagem automática do Sistema de chamados FACOM.</p>
        </div>`
    }

    // Idempotência: evita reenviar o mesmo e-mail (mesma chave + destinatário) em janela curta
    if (idempotencyKey) {
      const { data: dup } = await supabase
        .from('email_send_logs')
        .select('id')
        .eq('recipient_email', toLower)
        .eq('template_name', templateName)
        .eq('context', idempotencyKey)
        .eq('status', 'sent')
        .gte('created_at', new Date(Date.now() - 5 * 60 * 1000).toISOString())
        .limit(1)
        .maybeSingle()
      if (dup?.id) {
        return new Response(JSON.stringify({ skipped: true, reason: 'duplicate', id: dup.id }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200,
        })
      }
    }

    const textContent = htmlToText(htmlContent) || subject || 'FACOM Service Desk'

    if (activeProvider !== 'resend' || !finalApiKey) {
      const recipients = [to, ...ccList]
      const results = []
      for (const recipient of recipients) {
        const { data: enqueueResult, error: enqueueError } = await supabase.rpc('enqueue_email', {
          message: {
            to: recipient,
            recipient_email: recipient,
            subject,
            html: htmlContent,
            text: textContent,
            context: templateName,
            label: templateName,
            related_user_id: callerUserId,
            purpose: 'transactional',
            idempotency_key: `${idempotencyKey || crypto.randomUUID()}:${recipient}`,
            ...(payload?.ticketId ? { related_ticket_id: payload.ticketId } : {}),
            metadata: { source: 'send-app-email', primary_to: to, cc: ccList, payload },
          },
        })

        if (enqueueError || enqueueResult?.success === false) {
          return new Response(JSON.stringify({ error: enqueueError?.message || enqueueResult?.error || 'Falha ao enfileirar e-mail' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          })
        }
        results.push({ recipient, result: enqueueResult })
      }

      return new Response(JSON.stringify({ success: true, status: 'queued', results }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      })
    }

    const resendBody: Record<string, any> = {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      return new Response(JSON.stringify(enqueueResult), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      })
    }

    const resendBody: Record<string, any> = {
      from: `${fromName} <${fromEmail}>`,
      to: [to],
      subject: subject,
      html: htmlContent,
      text: textContent,
    }
    if (ccList.length > 0) resendBody.cc = ccList

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${finalApiKey}`,
      },
      body: JSON.stringify(resendBody),
    })

    const resData = await res.json()
    
    try {
      await supabase.from('email_send_logs').insert({
        provider: activeProvider || 'resend',
        recipient_email: toLower,
        email_to: ccList.length > 0 ? `${to}; cc: ${ccList.join(', ')}` : to,
        from_email: fromEmail,
        subject: subject,
        template_name: templateName,
        status: res.ok ? 'sent' : 'failed',
        message_id: resData.id,
        error_message: res.ok ? null : JSON.stringify(resData),
        sent_at: res.ok ? new Date().toISOString() : null,
        related_user_id: callerUserId,
        context: idempotencyKey || null,
        metadata: { source: 'send-app-email', cc: ccList, payload, html: htmlContent, text: textContent },
      })
    } catch (logError) {
      console.error('Erro ao gravar log:', logError)
    }

    if (!res.ok) {
      return new Response(JSON.stringify(resData), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    return new Response(JSON.stringify(resData), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })

  } catch (error) {
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    })
  }
})
