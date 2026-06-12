/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Container, Head, Html, Preview, Text, Section } from 'npm:@react-email/components@0.0.22'
import { Signature } from './Signature.tsx'

interface Props { siteName?: string; userName?: string; code?: string; type?: 'signup' | 'recovery' }

export const VerificationCodeEmail = ({ siteName = 'Sistema de chamados FACOM', userName = 'Usuário', code, type = 'signup' }: Props) => (
  <Html lang="pt-BR">
    <Head>
      <meta name="color-scheme" content="light only" />
      <meta name="supported-color-schemes" content="light" />
    </Head>
    <Preview>{type === 'signup' ? `Código de confirmação: ${code}` : `Código de recuperação: ${code}`}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={text}>Olá, {userName}.</Text>
        <Text style={text}>
          {type === 'signup'
            ? 'Seu código de confirmação é:'
            : 'Recebemos uma solicitação para recuperação de senha. Use o código abaixo para criar uma nova senha:'}
        </Text>
        <Section style={codeBox}>
          <Text style={codeStyle}>{code}</Text>
        </Section>
        <Text style={text}>Este código expira em 15 minutos.</Text>
        <Signature />
      </Container>
    </Body>
  </Html>
)

export default VerificationCodeEmail

const main = { backgroundColor: '#ffffff', fontFamily: 'sans-serif', color: '#111827' }
const container = { padding: '20px', maxWidth: '600px' }
const text = { fontSize: '16px', color: '#111827', lineHeight: '1.5', margin: '0 0 10px' }
const codeBox = {
  backgroundColor: '#ffffff',
  border: '2px solid #2563eb',
  borderRadius: '8px',
  padding: '16px 24px',
  margin: '20px 0',
  textAlign: 'center' as const,
}
const codeStyle = {
  fontSize: '32px',
  fontWeight: 'bold' as const,
  color: '#2563eb',
  letterSpacing: '8px',
  margin: '0',
  fontFamily: 'Courier New, monospace',
}
