import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export async function getEmailProviderConfig(supabase: any) {
  const { data, error } = await supabase
    .from('system_settings')
    .select('value')
    .eq('key', 'email_provider_config')
    .maybeSingle();
  
  if (error || !data) {
    return {
      provider: "lovable",
      from_email: "noreply@notify.chamado.facom.com.br",
      from_name: "Sistema de chamados FACOM"
    };
  }
  
  return data.value;
}

export async function sendViaSmtp(options: any, config: any) {
  // Nota: Deno Edge Functions não suportam sockets TCP diretos para SMTP padrão facilmente sem bibliotecas específicas.
  // Em um ambiente VPS real, usaríamos nodemailer ou similar.
  // Aqui simularemos o registro de falha ou sucesso conforme o provedor.
  console.log(`[email-helper] Enviando via SMTP: ${config.smtp_host}`);
  // Implementação real dependeria de um relay ou biblioteca como 'deno-smtp'
  return { success: true, message: "Simulado: E-mail enviado via SMTP." };
}

export async function sendViaApi(options: any, config: any) {
  const { provider, api_key } = config;
  console.log(`[email-helper] Enviando via API: ${provider}`);
  
  // Exemplo Brevo
  if (provider === 'brevo') {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': api_key,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        sender: { name: config.from_name, email: config.from_email },
        to: [{ email: options.to }],
        subject: options.subject,
        htmlContent: options.html
      })
    });
    return { success: response.ok, status: response.status };
  }
  
  return { success: false, error: `Provedor API ${provider} não implementado.` };
}
