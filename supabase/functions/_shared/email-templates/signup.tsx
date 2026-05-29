/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'
import {
  Body, Button, Container, Head, Heading, Html, Link, Preview, Text, Section,
} from 'npm:@react-email/components@0.0.22'

interface SignupEmailProps {
  siteName: string
  siteUrl: string
  recipient: string
  confirmationUrl: string
  code?: string
  name?: string
}

export const SignupEmail = ({
  siteName, siteUrl, recipient, confirmationUrl, code, name,
}: SignupEmailProps) => (
  <Html lang="pt-BR" dir="ltr">
    <Head />
    <Preview>Confirme seu cadastro no {siteName}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={h1}>Confirme seu e-mail</Heading>
        <Text style={text}>Olá, {name || 'Usuário'}.</Text>
        <Text style={text}>
          Recebemos seu cadastro no{' '}
          <Link href={siteUrl} style={link}><strong>{siteName}</strong></Link>{' '}
          com o e-mail <strong>{recipient}</strong>.
        </Text>
        {code && (
          <Section style={codeBox}>
            <Text style={codeLabel}>Seu código de confirmação</Text>
            <Text style={codeStyle}>{code}</Text>
          </Section>
        )}
        <Text style={text}>Ou clique no botão abaixo para confirmar seu cadastro:</Text>
        <Button style={button} href={confirmationUrl}>Confirmar cadastro</Button>
        <Text style={footer}>
          Se você não fez este cadastro, ignore este e-mail.
          <br />FACOM F de Almeida Construções LTDA
        </Text>
      </Container>
    </Body>
  </Html>
)

export default SignupEmail

const main = { backgroundColor: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif' }
const container = { padding: '32px 28px', maxWidth: '560px' }
const h1 = { fontSize: '22px', fontWeight: 'bold' as const, color: '#0f172a', margin: '0 0 20px' }
const text = { fontSize: '15px', color: '#475569', lineHeight: '1.6', margin: '0 0 16px' }
const link = { color: '#2563eb', textDecoration: 'underline' }
const button = {
  backgroundColor: '#2563eb', color: '#ffffff', fontSize: '15px', fontWeight: 'bold' as const,
  borderRadius: '12px', padding: '14px 28px', textDecoration: 'none', display: 'inline-block', margin: '8px 0 24px',
}
const codeBox = {
  backgroundColor: '#f1f5f9', borderRadius: '12px', padding: '20px', textAlign: 'center' as const, margin: '20px 0',
}
const codeLabel = { fontSize: '12px', color: '#64748b', textTransform: 'uppercase' as const, letterSpacing: '0.5px', margin: '0 0 8px' }
const codeStyle = { fontSize: '32px', fontWeight: 'bold' as const, color: '#0f172a', letterSpacing: '6px', margin: 0, fontFamily: 'monospace' }
const footer = { fontSize: '12px', color: '#94a3b8', margin: '32px 0 0', borderTop: '1px solid #e2e8f0', paddingTop: '20px', lineHeight: '1.5' }
