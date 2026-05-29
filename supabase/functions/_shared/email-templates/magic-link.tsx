/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Container, Head, Html, Preview, Text } from 'npm:@react-email/components@0.0.22'

interface Props { siteName?: string; confirmationUrl?: string }

export const MagicLinkEmail = ({ siteName = 'FACOM Service Desk', confirmationUrl }: Props) => (
  <Html lang="pt-BR">
    <Head />
    <Preview>Seu link de acesso - {siteName}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={text}>Olá.</Text>
        <Text style={text}>Use o link abaixo para acessar sua conta no <strong>{siteName}</strong>:</Text>
        <Text style={text}>
          <a href={confirmationUrl}>{confirmationUrl}</a>
        </Text>
        <Text style={text}>Este link é válido por tempo limitado.</Text>
        <Text style={footer}>FACOM F de Almeida Construções LTDA</Text>
      </Container>
    </Body>
  </Html>
)

export default MagicLinkEmail

const main = { backgroundColor: '#ffffff', fontFamily: 'sans-serif' }
const container = { padding: '20px', maxWidth: '600px' }
const text = { fontSize: '16px', color: '#333', lineHeight: '1.5' }
const footer = { fontSize: '14px', color: '#666', marginTop: '40px', borderTop: '1px solid #eee', paddingTop: '20px' }
