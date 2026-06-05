/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import {
  Body, Container, Head, Html, Preview, Text, Section,
} from 'npm:@react-email/components@0.0.22'
import { Signature } from './Signature.tsx'

interface SignupEmailProps {
  name?: string
  code?: string
}

export const SignupEmail = ({
  name = 'usuário', code,
}: SignupEmailProps) => (
  <Html lang="pt-BR">
    <Head>
      <meta name="color-scheme" content="light only" />
      <meta name="supported-color-schemes" content="light" />
    </Head>
    <Preview>Seu código de confirmação: {code}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={text}>Olá, {name}.</Text>
        <Text style={text}>Seu código de confirmação é:</Text>
        <Section style={codeBox}>
          <Text style={codeStyle}>{code}</Text>
        </Section>
        <Text style={text}>Este código expira em 15 minutos.</Text>
        <Text style={text}>Se você não solicitou este cadastro, ignore esta mensagem.</Text>
        <Signature />
      </Container>
    </Body>
  </Html>
)

export default SignupEmail

const main = { backgroundColor: '#ffffff', fontFamily: 'sans-serif', color: '#111827' }
const container = { padding: '20px', maxWidth: '560px' }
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
