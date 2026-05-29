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
  Section,
} from 'npm:@react-email/components@0.0.22'

interface VerificationCodeEmailProps {
  siteName: string
  userName: string
  code: string
  type: 'signup' | 'recovery'
}

export const VerificationCodeEmail = ({
  siteName,
  userName,
  code,
  type,
}: VerificationCodeEmailProps) => {
  const isSignup = type === 'signup';
  const title = isSignup ? 'Confirmação de cadastro' : 'Recuperação de senha';
  const previewText = isSignup 
    ? `Código de confirmação - ${siteName}` 
    : `Recuperação de senha - ${siteName}`;

  return (
    <Html lang="pt-BR" dir="ltr">
      <Head />
      <Preview>{previewText}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>{title}</Heading>
          <Text style={text}>
            Olá, <strong>{userName}</strong>.
          </Text>
          <Text style={text}>
            {isSignup 
              ? 'Seu código de confirmação é:' 
              : 'Recebemos uma solicitação para recuperação de senha. Use o código abaixo para criar uma nova senha:'}
          </Text>
          <Section style={codeContainer}>
            <Text style={codeText}>{code}</Text>
          </Section>
          <Text style={text}>
            Este código expira em 15 minutos.
          </Text>
          <Text style={footer}>
            {isSignup 
              ? 'Se você não solicitou este cadastro, ignore esta mensagem.' 
              : 'Se você não solicitou esta recuperação, ignore esta mensagem.'}
          </Text>
          <Text style={signature}>FACOM F de Almeida Construções LTDA</Text>
        </Container>
      </Body>
    </Html>
  );
}

export default VerificationCodeEmail

const main = { backgroundColor: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif' }
const container = { padding: '24px 28px', maxWidth: '560px' }
const h1 = { fontSize: '22px', fontWeight: 'bold' as const, color: '#0f172a', margin: '0 0 20px' }
const text = { fontSize: '14px', color: '#475569', lineHeight: '1.6', margin: '0 0 18px' }
const codeContainer = { 
  background: '#f1f5f9', 
  borderRadius: '8px', 
  padding: '24px', 
  textAlign: 'center' as const,
  margin: '20px 0'
}
const codeText = { 
  fontSize: '32px', 
  fontWeight: 'bold' as const, 
  letterSpacing: '8px', 
  color: '#0f172a',
  margin: '0'
}
const footer = { fontSize: '12px', color: '#94a3b8', margin: '30px 0 0', lineHeight: '1.5' }
const signature = { fontSize: '12px', color: '#94a3b8', margin: '20px 0 0', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }
