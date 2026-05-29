/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'
import {
  Body, Button, Container, Head, Heading, Html, Preview, Text, Section,
} from 'npm:@react-email/components@0.0.22'

interface RecoveryEmailProps {
  siteName: string
  confirmationUrl: string
  code?: string
  name?: string
}

export const RecoveryEmail = ({ siteName, confirmationUrl, code, name }: RecoveryEmailProps) => (
  <Html lang="pt-BR" dir="ltr">
    <Head />
    <Preview>Redefina sua senha no {siteName}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={h1}>Recuperação de senha</Heading>
        <Text style={text}>Olá, {name || 'Usuário'}.</Text>
        <Text style={text}>Recebemos uma solicitação para redefinir a senha da sua conta no <strong>{siteName}</strong>.</Text>
        {code && (
          <Section style={codeBox}>
            <Text style={codeLabel}>Código de verificação</Text>
            <Text style={codeStyle}>{code}</Text>
          </Section>
        )}
        <Text style={text}>Você também pode clicar no botão abaixo para criar uma nova senha:</Text>
        <Button style={button} href={confirmationUrl}>Redefinir senha</Button>
        <Text style={footer}>
          Se você não solicitou esta alteração, ignore este e-mail — sua senha permanecerá a mesma.
          <br />FACOM F de Almeida Construções LTDA
        </Text>
      </Container>
    </Body>
  </Html>
)

export default RecoveryEmail

const main = { backgroundColor: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif' }
const container = { padding: '32px 28px', maxWidth: '560px' }
const h1 = { fontSize: '22px', fontWeight: 'bold' as const, color: '#0f172a', margin: '0 0 20px' }
const text = { fontSize: '15px', color: '#475569', lineHeight: '1.6', margin: '0 0 16px' }
const button = {
  backgroundColor: '#2563eb', color: '#ffffff', fontSize: '15px', fontWeight: 'bold' as const,
  borderRadius: '12px', padding: '14px 28px', textDecoration: 'none', display: 'inline-block', margin: '8px 0 24px',
}
const codeBox = { backgroundColor: '#f1f5f9', borderRadius: '12px', padding: '20px', textAlign: 'center' as const, margin: '20px 0' }
const codeLabel = { fontSize: '12px', color: '#64748b', textTransform: 'uppercase' as const, letterSpacing: '0.5px', margin: '0 0 8px' }
const codeStyle = { fontSize: '32px', fontWeight: 'bold' as const, color: '#0f172a', letterSpacing: '6px', margin: 0, fontFamily: 'monospace' }
const footer = { fontSize: '12px', color: '#94a3b8', margin: '32px 0 0', borderTop: '1px solid #e2e8f0', paddingTop: '20px', lineHeight: '1.5' }
