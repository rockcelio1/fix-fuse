/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import {
  Body, Container, Head, Html, Preview, Text, Section,
} from 'npm:@react-email/components@0.0.22'
import { Signature } from './Signature.tsx'

interface RecoveryEmailProps {
  name?: string
  code?: string
  confirmationUrl?: string
}

export const RecoveryEmail = ({
  name = 'usuário', code, confirmationUrl,
}: RecoveryEmailProps) => {
  const normalizedCode = typeof code === 'string' ? code.trim() : ''
  const hasCode = /^\d{4,8}$/.test(normalizedCode)

  return (
  <Html lang="pt-BR">
    <Head>
      <meta name="color-scheme" content="light only" />
      <meta name="supported-color-schemes" content="light" />
    </Head>
    <Preview>{hasCode ? `Código de recuperação: ${normalizedCode}` : 'Recuperação de senha - Sistema de chamados FACOM'}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={text}>Olá, {name}.</Text>
        <Text style={text}>Recebemos uma solicitação para recuperação de senha.</Text>
        <Text style={text}>{hasCode ? 'Use o código abaixo para criar uma nova senha:' : 'Use o link seguro abaixo para criar uma nova senha:'}</Text>
        {hasCode ? (
          <>
            <Section style={codeBox}>
              <Text style={codeStyle}>{normalizedCode}</Text>
            </Section>
            <Text style={fallbackText}>Código de recuperação: <strong>{normalizedCode}</strong></Text>
          </>
        ) : confirmationUrl ? (
          <Text style={linkText}><a href={confirmationUrl} style={linkStyle}>Criar nova senha</a></Text>
        ) : (
          <Text style={fallbackText}>Não foi possível exibir o código neste e-mail. Solicite um novo código no sistema.</Text>
        )}
        <Text style={text}>Este código expira em 15 minutos.</Text>
        <Text style={text}>Se você não solicitou esta recuperação, ignore esta mensagem.</Text>
        <Signature />
      </Container>
    </Body>
  </Html>
  )
}

export default RecoveryEmail

const main = { backgroundColor: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif', color: '#111827' }
const container = { padding: '20px', maxWidth: '560px' }
const text = { fontSize: '16px', color: '#111827', lineHeight: '1.5', margin: '0 0 10px' }
const codeBox = { backgroundColor: '#ffffff', border: '2px solid #2563eb', borderRadius: '8px', padding: '16px 24px', margin: '20px 0', textAlign: 'center' as const }
const codeStyle = { fontSize: '34px', fontWeight: 'bold' as const, color: '#2563eb', letterSpacing: '8px', margin: '0', fontFamily: 'Courier New, monospace' }
const fallbackText = { fontSize: '14px', color: '#111827', lineHeight: '1.5', margin: '0 0 16px', textAlign: 'center' as const }
const linkText = { fontSize: '16px', lineHeight: '1.5', margin: '24px 0', textAlign: 'center' as const }
const linkStyle = { backgroundColor: '#2563eb', borderRadius: '8px', color: '#ffffff', display: 'inline-block', fontWeight: 'bold' as const, padding: '12px 20px', textDecoration: 'none' }
