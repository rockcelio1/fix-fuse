import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4"

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { to, subject, templateName, payload, fromName, fromEmail, provider } = await req.json()

    if (!to || !subject) {
      throw new Error('Destinatário e assunto são obrigatórios')
    }

    const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!)

    // Buscar a API Key configurada no banco de dados se não for o Lovable padrão
    let finalApiKey = RESEND_API_KEY
    if (provider === 'resend') {
      const { data: dbSettings } = await supabase
        .from('external_settings')
        .select('key_value')
        .eq('key_name', 'api_key')
        .maybeSingle()
      
      if (dbSettings?.key_value) {
        finalApiKey = dbSettings.key_value
        console.log('Usando API Key configurada no banco de dados')
      }
    }

    // Simulação básica de renderização de template (pode ser expandido com React Email se necessário)
    // Para agora, usaremos uma estrutura HTML básica baseada no templateName
    let htmlContent = `<div><h1>${subject}</h1><p>Template: ${templateName}</p><pre>${JSON.stringify(payload, null, 2)}</pre></div>`
    
    // Customização básica por template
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
          <p style="font-size: 12px; color: #666;">FACOM Service Desk - Sistema de Chamados</p>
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
          <p><strong>Importante:</strong> Por favor, verifique se o problema foi efetivamente sanado. Sua avaliação é obrigatória para a abertura de novos chamados.</p>
          <p><a href="${payload.link}" style="display: inline-block; padding: 10px 20px; background-color: #28a745; color: white; text-decoration: none; border-radius: 5px;">Avaliar e Confirmar Resolução</a></p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
          <p style="font-size: 12px; color: #666;">FACOM Service Desk - Por favor, não responda a este e-mail.</p>
        </div>
      `
    }


    // Executa o envio
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${finalApiKey}`,
      },
      body: JSON.stringify({
        from: `${fromName} <${fromEmail}>`,
        to: [to],
        subject: subject,
        html: htmlContent,
      }),
    })

    const resData = await res.json()
    
    // Log síncrono para garantir persistência e depuração
    try {
      await supabase.from('email_send_logs').insert({
        provider: provider || 'resend',
        recipient_email: to,
        email_to: to,
        from_email: fromEmail,
        subject: subject,
        template_name: templateName,
        status: res.ok ? 'sent' : 'failed',
        message_id: resData.id,
        error_message: res.ok ? null : JSON.stringify(resData),
        sent_at: res.ok ? new Date().toISOString() : null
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
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    })
  }
})
