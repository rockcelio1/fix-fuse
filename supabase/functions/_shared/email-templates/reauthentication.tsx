/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'
import {
  Body, Container, Head, Heading, Html, Preview, Text, Section,
} from 'npm:@react-email/components@0.0.22'

interface ReauthEmailProps {
  token?: string
  code?: string
}

export const ReauthenticationEmail = ({ token, code }: ReauthEmailProps) => {
  const value = code || token || ''
  return (
    <Html lang="pt-BR" dir="ltr">
      <Head />
      <Preview>Seu código de verificação</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>Código de verificação</Heading>
          <Text style={text}>Use o código abaixo para confirmar sua identidade no FACOM Service Desk.</Text>
          <Section style={codeBox}>
            <Text style={codeStyle}>{value}</Text>
          </Section>
          <Text style={text}>Este código é válido por tempo limitado e deve ser usado apenas uma vez.</Text>
          <Text style={footer}>
            Se você não solicitou este código, ignore este e-mail.
            <br />FACOM F de Almeida Construções LTDA
          </Text>
        </Container>
      </Body>
    </Html>
  )
}

export default ReauthenticationEmail

const main = { backgroundColor: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif' }
const container = { padding: '32px 28px', maxWidth: '560px' }
const h1 = { fontSize: '22px', fontWeight: 'bold' as const, color: '#0f172a', margin: '0 0 20px' }
const text = { fontSize: '15px', color: '#475569', lineHeight: '1.6', margin: '0 0 16px' }
const codeBox = { backgroundColor: '#f1f5f9', borderRadius: '12px', padding: '24px', textAlign: 'center' as const, margin: '20px 0' }
const codeStyle = { fontSize: '36px', fontWeight: 'bold' as const, color: '#0f172a', letterSpacing: '8px', margin: 0, fontFamily: 'monospace' }
const footer = { fontSize: '12px', color: '#94a3b8', margin: '32px 0 0', borderTop: '1px solid #e2e8f0', paddingTop: '20px', lineHeight: '1.5' }
