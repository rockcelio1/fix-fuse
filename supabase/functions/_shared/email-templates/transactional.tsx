/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Container, Head, Html, Img, Preview, Section, Text } from 'npm:@react-email/components@0.0.22'
import { Signature } from './Signature.tsx'

// CDN-hosted brand logo (immutable URL — cache-busted automatically by UUID)
const BRAND_LOGO_URL = 'https://chamado.facom.com.br/__l5e/assets-v1/86c7681c-de7e-4348-acd5-a541933f58cb/logo-chamados-facom.png'

interface Props { 
  name?: string; 
  ticket_number?: string; 
  ticket_title?: string; 
  category?: string;
  priority?: string; 
  technician_name?: string;
  requester_name?: string;
  last_message?: string;
  solution?: string;
  type?: 'teste_envio' | 'novo_chamado_aberto' | 'chamado_atribuido' | 'nova_resposta_chamado' | 'chamado_resolvido' | 'confirmacao_cadastro' | 'boas_vindas' | 'recuperacao_senha' | 'relato_problema';
  code?: string;
  report_title?: string;
  report_description?: string;
  report_route?: string;
  report_id?: string;
}


export const TransactionalEmail = ({ 
  name = 'usuário', 
  ticket_number, 
  ticket_title, 
  category,
  priority, 
  technician_name = 'técnico',
  requester_name,
  last_message,
  solution,
  type = 'teste_envio',
  code,
  report_title,
  report_description,
  report_route,
  report_id,
}: Props) => {

  let previewText = "Notificação - Sistema de chamados FACOM";
  let content = null;

  switch (type) {
    case 'confirmacao_cadastro':
      previewText = "Código de confirmação - Sistema de chamados FACOM";
      content = (
        <>
          <Text style={text}>Olá, {name}.</Text>
          <Text style={text}>Seu código de confirmação é:</Text>
          <div style={{ textAlign: 'center', margin: '30px 0', fontSize: '32px', fontWeight: 'bold', letterSpacing: '5px', color: '#2563eb' }}>
            {code}
          </div>
          <Text style={text}>Este código expira em 15 minutos.</Text>
          <Text style={text}>Se você não solicitou este cadastro, ignore esta mensagem.</Text>
        </>
      );
      break;
    case 'boas_vindas':
      previewText = "Bem-vindo ao Sistema de chamados FACOM";
      content = (
        <>
          <Text style={text}>Olá, {name}.</Text>
          <Text style={text}>Seu cadastro foi confirmado com sucesso.</Text>
          <Text style={text}>Agora você já pode acessar o Sistema de chamados FACOM para abrir chamados, acompanhar atendimentos e consultar a base de conhecimento.</Text>
        </>
      );
      break;
    case 'recuperacao_senha':
      previewText = "Recuperação de senha - Sistema de chamados FACOM";
      content = (
        <>
          <Text style={text}>Olá, {name}.</Text>
          <Text style={text}>Recebemos uma solicitação para recuperação de senha.</Text>
          <Text style={text}>Use o código abaixo para criar uma nova senha:</Text>
          <div style={{ textAlign: 'center', margin: '30px 0', fontSize: '32px', fontWeight: 'bold', letterSpacing: '5px', color: '#2563eb' }}>
            {code}
          </div>
          <Text style={text}>Este código expira em 15 minutos.</Text>
          <Text style={text}>Se você não solicitou esta recuperação, ignore esta mensagem.</Text>
        </>
      );
      break;
    case 'teste_envio':
      previewText = "Teste de envio - Sistema de chamados FACOM";
      content = (
        <>
          <Text style={text}>Olá.</Text>
          <Text style={text}>Este é um e-mail de teste do Sistema de chamados FACOM.</Text>
          <Text style={text}>Se você recebeu esta mensagem, o envio de e-mails pelo Lovable Emails está funcionando corretamente.</Text>
        </>
      );
      break;
    case 'novo_chamado_aberto':
      previewText = `Novo chamado aberto - ${ticket_number}`;
      content = (
        <>
          <Text style={text}>Olá, {name}.</Text>
          <Text style={text}>Seu chamado foi aberto com sucesso.</Text>
          <Text style={text}>Número do chamado: <strong>{ticket_number}</strong></Text>
          <Text style={text}>Título: {ticket_title}</Text>
          <Text style={text}>Categoria: {category}</Text>
          <Text style={text}>Prioridade: {priority}</Text>
          <Text style={text}>Status: Novo</Text>
          <Text style={text}>A equipe de TI acompanhará sua solicitação.</Text>
        </>
      );
      break;
    case 'chamado_atribuido':
      previewText = `Chamado atribuído - ${ticket_number}`;
      content = (
        <>
          <Text style={text}>Olá, {technician_name}.</Text>
          <Text style={text}>Um chamado foi atribuído para você.</Text>
          <Text style={text}>Número do chamado: <strong>{ticket_number}</strong></Text>
          <Text style={text}>Título: {ticket_title}</Text>
          <Text style={text}>Solicitante: {requester_name}</Text>
          <Text style={text}>Prioridade: {priority}</Text>
          <Text style={text}>Acesse o sistema para verificar os detalhes.</Text>
        </>
      );
      break;
    case 'nova_resposta_chamado':
      previewText = `Nova resposta no chamado - ${ticket_number}`;
      content = (
        <>
          <Text style={text}>Olá, {name}.</Text>
          <Text style={text}>Seu chamado recebeu uma nova atualização.</Text>
          <Text style={text}>Número do chamado: <strong>{ticket_number}</strong></Text>
          <Text style={text}>Título: {ticket_title}</Text>
          <Text style={text}>Última atualização: {last_message}</Text>
          <Text style={text}>Acesse o sistema para visualizar os detalhes.</Text>
        </>
      );
      break;
    case 'chamado_resolvido':
      previewText = `Chamado resolvido - ${ticket_number}`;
      content = (
        <>
          <Text style={text}>Olá, {name}.</Text>
          <Text style={text}>Seu chamado foi marcado como resolvido.</Text>
          <Text style={text}>Número do chamado: <strong>{ticket_number}</strong></Text>
          <Text style={text}>Título: {ticket_title}</Text>
          <Text style={text}>Solução aplicada: {solution}</Text>
          <Text style={text}>Caso o problema continue, acesse o sistema e solicite a reabertura.</Text>
        </>
      );
      break;
    case 'relato_problema':
      previewText = `Novo relato de problema — ${report_title ?? ''}`;
      content = (
        <>
          <Text style={text}>Olá, {name}.</Text>
          <Text style={text}>Um novo <strong>relato de problema</strong> foi registrado no sistema e precisa de atenção da equipe técnica.</Text>
          <Text style={text}>Título: <strong>{report_title}</strong></Text>
          {requester_name ? <Text style={text}>Relator: {requester_name}</Text> : null}
          {priority ? <Text style={text}>Prioridade: {priority}</Text> : null}
          {report_route ? <Text style={text}>Tela / Rota: {report_route}</Text> : null}
          {report_description ? <Text style={text}>Descrição: {report_description}</Text> : null}
          <Text style={text}>
            Acesse o painel de <a href={`https://chamado.facom.com.br/admin/issue-reports${report_id ? `?id=${report_id}` : ''}`}>Relatórios de Erro</a> para tratar este relato.
          </Text>
        </>
      );
      break;
  }


  return (
    <Html lang="pt-BR">
      <Head />
      <Preview>{previewText}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={logoSection}>
            <Img
              src={BRAND_LOGO_URL}
              alt="CHAMADOS FACOM"
              width="180"
              style={logoImg}
            />
          </Section>
          {content}
          <Signature />
        </Container>
      </Body>
    </Html>
  );
}

export default TransactionalEmail

const main = { backgroundColor: '#ffffff', fontFamily: 'sans-serif' }
const container = { padding: '20px', maxWidth: '600px' }
const text = { fontSize: '16px', color: '#333', lineHeight: '1.5', margin: '0 0 10px' }
const logoSection = { textAlign: 'center' as const, padding: '16px 0 24px 0' }
const logoImg = { display: 'block', margin: '0 auto', width: '180px', height: 'auto', border: '0' }
