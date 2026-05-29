/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Container, Head, Html, Preview, Text } from 'npm:@react-email/components@0.0.22'

interface Props { 
  name?: string; 
  ticket_number?: string; 
  ticket_title?: string; 
  priority?: string; 
  technician_name?: string;
  type?: 'test' | 'opened' | 'assigned' | 'updated' | 'resolved';
}

export const TransactionalEmail = ({ 
  name = 'usuário', 
  ticket_number, 
  ticket_title, 
  priority, 
  technician_name = 'técnico',
  type = 'test'
}: Props) => {
  let previewText = "Notificação - FACOM Service Desk";
  let content = null;

  switch (type) {
    case 'test':
      previewText = "Teste de envio - FACOM Service Desk";
      content = (
        <>
          <Text style={text}>Olá.</Text>
          <Text style={text}>Este é um e-mail de teste do FACOM Service Desk.</Text>
          <Text style={text}>Se você recebeu esta mensagem, o envio de e-mails pelo Lovable Emails está funcionando corretamente.</Text>
        </>
      );
      break;
    case 'opened':
      previewText = `Novo chamado aberto - ${ticket_number}`;
      content = (
        <>
          <Text style={text}>Olá, {name}.</Text>
          <Text style={text}>Seu chamado foi aberto com sucesso.</Text>
          <Text style={text}>Número: <strong>{ticket_number}</strong></Text>
          <Text style={text}>Título: {ticket_title}</Text>
          <Text style={text}>Status: Novo</Text>
          <Text style={text}>A equipe de TI acompanhará sua solicitação.</Text>
        </>
      );
      break;
    case 'assigned':
      previewText = `Chamado atribuído - ${ticket_number}`;
      content = (
        <>
          <Text style={text}>Olá, {technician_name}.</Text>
          <Text style={text}>Um chamado foi atribuído para você.</Text>
          <Text style={text}>Número: <strong>{ticket_number}</strong></Text>
          <Text style={text}>Título: {ticket_title}</Text>
          <Text style={text}>Prioridade: {priority}</Text>
          <Text style={text}>Acesse o sistema para verificar os detalhes.</Text>
        </>
      );
      break;
    case 'updated':
      previewText = `Nova resposta no chamado - ${ticket_number}`;
      content = (
        <>
          <Text style={text}>Olá, {name}.</Text>
          <Text style={text}>Seu chamado recebeu uma nova atualização.</Text>
          <Text style={text}>Número: <strong>{ticket_number}</strong></Text>
          <Text style={text}>Título: {ticket_title}</Text>
          <Text style={text}>Acesse o sistema para visualizar os detalhes.</Text>
        </>
      );
      break;
    case 'resolved':
      previewText = `Chamado resolvido - ${ticket_number}`;
      content = (
        <>
          <Text style={text}>Olá, {name}.</Text>
          <Text style={text}>Seu chamado foi marcado como resolvido.</Text>
          <Text style={text}>Número: <strong>{ticket_number}</strong></Text>
          <Text style={text}>Título: {ticket_title}</Text>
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
          <Text style={footer}>FACOM F de Almeida Construções LTDA</Text>
        </Container>
      </Body>
    </Html>
  );
}

export default TransactionalEmail

const main = { backgroundColor: '#ffffff', fontFamily: 'sans-serif' }
const container = { padding: '20px', maxWidth: '600px' }
const text = { fontSize: '16px', color: '#333', lineHeight: '1.5' }
const footer = { fontSize: '14px', color: '#666', marginTop: '40px', borderTop: '1px solid #eee', paddingTop: '20px' }
