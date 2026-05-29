/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Container, Head, Html, Preview, Text } from 'npm:@react-email/components@0.0.22'
import { Signature } from './Signature.tsx'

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
  type?: 'teste_envio' | 'novo_chamado_aberto' | 'chamado_atribuido' | 'nova_resposta_chamado' | 'chamado_resolvido' | 'confirmacao_cadastro' | 'boas_vindas' | 'recuperacao_senha';
  code?: string;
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
  code
}: Props) => {
  let previewText = "Notificação - FACOM Service Desk";
  let content = null;

  switch (type) {
    case 'teste_envio':
      previewText = "Teste de envio - FACOM Service Desk";
      content = (
        <>
          <Text style={text}>Olá.</Text>
          <Text style={text}>Este é um e-mail de teste do FACOM Service Desk.</Text>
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
  }

  return (
    <Html lang="pt-BR">
      <Head />
      <Preview>{previewText}</Preview>
      <Body style={main}>
        <Container style={container}>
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
