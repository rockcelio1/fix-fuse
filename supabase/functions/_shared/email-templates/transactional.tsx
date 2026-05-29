/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Text,
} from 'npm:@react-email/components@0.0.22'

interface TransactionalEmailProps {
  siteName: string
  userName: string
  title: string
  content: string
  ticketNumber?: string
  ticketTitle?: string
  priority?: string
  techName?: string
}

export const TransactionalEmail = ({
  siteName,
  userName,
  title,
  content,
  ticketNumber,
  ticketTitle,
  priority,
  techName,
}: TransactionalEmailProps) => (
  <Html lang="pt-BR" dir="ltr">
    <Head />
    <Preview>{title}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={h1}>{title}</Heading>
        <Text style={text}>
          Olá, <strong>{techName || userName}</strong>.
        </Text>
        <Text style={text}>{content}</Text>
        
        {(ticketNumber || ticketTitle) && (
          <div style={detailsContainer}>
            {ticketNumber && (
              <Text style={detailItem}>
                <strong>Número:</strong> {ticketNumber}
              </Text>
            )}
            {ticketTitle && (
              <Text style={detailItem}>
                <strong>Título:</strong> {ticketTitle}
              </Text>
            )}
            {priority && (
              <Text style={detailItem}>
                <strong>Prioridade:</strong> {priority}
              </Text>
            )}
          </div>
        )}

        <Text style={text}>
          Acesse o sistema para verificar os detalhes.
        </Text>
        
        <Text style={signature}>FACOM F de Almeida Construções LTDA</Text>
      </Container>
    </Body>
  </Html>
)

export default TransactionalEmail

const main = { backgroundColor: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif' }
const container = { padding: '24px 28px', maxWidth: '560px' }
const h1 = { fontSize: '20px', fontWeight: 'bold' as const, color: '#0f172a', margin: '0 0 20px' }
const text = { fontSize: '14px', color: '#475569', lineHeight: '1.6', margin: '0 0 18px' }
const detailsContainer = {
  backgroundColor: '#f8fafc',
  border: '1px solid #e2e8f0',
  borderRadius: '8px',
  padding: '16px',
  margin: '20px 0'
}
const detailItem = { fontSize: '14px', color: '#1e293b', margin: '4px 0' }
const signature = { fontSize: '12px', color: '#94a3b8', margin: '30px 0 0', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }
