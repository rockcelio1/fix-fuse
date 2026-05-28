/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Text,
} from 'npm:@react-email/components@0.0.22'

interface RecoveryEmailProps {
  siteName: string
  confirmationUrl: string
}

export const RecoveryEmail = ({ siteName, confirmationUrl }: RecoveryEmailProps) => (
  <Html lang="pt-BR" dir="ltr">
    <Head />
    <Preview>Recuperação de senha - {siteName}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={h1}>Recuperar senha</Heading>
        <Text style={text}>
          Recebemos uma solicitação de redefinição de senha para sua conta no <strong>{siteName}</strong>.
        </Text>
        <Text style={text}>Clique no botão abaixo para cadastrar uma nova senha:</Text>
        <Button style={button} href={confirmationUrl}>
          Redefinir senha
        </Button>
        <Text style={footer}>
          Se você não solicitou esta alteração, ignore este e-mail. Sua senha atual permanecerá ativa.
        </Text>
        <Text style={signature}>FACOM F de Almeida Construções LTDA</Text>
      </Container>
    </Body>
  </Html>
)

export default RecoveryEmail

const main = { backgroundColor: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif' }
const container = { padding: '24px 28px', maxWidth: '560px' }
const h1 = { fontSize: '22px', fontWeight: 'bold' as const, color: '#0f172a', margin: '0 0 20px' }
const text = { fontSize: '14px', color: '#475569', lineHeight: '1.6', margin: '0 0 18px' }
const button = { backgroundColor: '#2563eb', color: '#ffffff', fontSize: '14px', borderRadius: '8px', padding: '12px 22px', textDecoration: 'none', fontWeight: 'bold' as const }
const footer = { fontSize: '12px', color: '#94a3b8', margin: '30px 0 0', lineHeight: '1.5' }
const signature = { fontSize: '12px', color: '#94a3b8', margin: '20px 0 0', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }
