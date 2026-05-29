/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'
import {
  Body, Button, Container, Head, Heading, Html, Preview, Text,
} from 'npm:@react-email/components@0.0.22'

interface EmailChangeEmailProps {
  siteName: string
  oldEmail?: string
  newEmail?: string
  email?: string
  confirmationUrl: string
}

export const EmailChangeEmail = ({ siteName, oldEmail, newEmail, email, confirmationUrl }: EmailChangeEmailProps) => (
  <Html lang="pt-BR" dir="ltr">
    <Head />
    <Preview>Confirme seu novo e-mail no {siteName}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={h1}>Confirme seu novo e-mail</Heading>
        <Text style={text}>Recebemos uma solicitação para alterar o e-mail da sua conta no <strong>{siteName}</strong>.</Text>
        {oldEmail && newEmail && (
          <Text style={text}>
            De: <strong>{oldEmail}</strong><br />
            Para: <strong>{newEmail}</strong>
          </Text>
        )}
        {!oldEmail && email && <Text style={text}>Novo e-mail: <strong>{email}</strong></Text>}
        <Text style={text}>Clique no botão abaixo para confirmar esta alteração:</Text>
        <Button style={button} href={confirmationUrl}>Confirmar novo e-mail</Button>
        <Text style={footer}>
          Se você não solicitou esta alteração, ignore este e-mail.
          <br />FACOM F de Almeida Construções LTDA
        </Text>
      </Container>
    </Body>
  </Html>
)

export default EmailChangeEmail

const main = { backgroundColor: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif' }
const container = { padding: '32px 28px', maxWidth: '560px' }
const h1 = { fontSize: '22px', fontWeight: 'bold' as const, color: '#0f172a', margin: '0 0 20px' }
const text = { fontSize: '15px', color: '#475569', lineHeight: '1.6', margin: '0 0 16px' }
const button = {
  backgroundColor: '#2563eb', color: '#ffffff', fontSize: '15px', fontWeight: 'bold' as const,
  borderRadius: '12px', padding: '14px 28px', textDecoration: 'none', display: 'inline-block', margin: '8px 0 24px',
}
const footer = { fontSize: '12px', color: '#94a3b8', margin: '32px 0 0', borderTop: '1px solid #e2e8f0', paddingTop: '20px', lineHeight: '1.5' }
