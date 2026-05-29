/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Container, Head, Html, Preview, Text } from 'npm:@react-email/components@0.0.22'

interface Props { siteName?: string; newEmail?: string }

export const EmailChangeEmail = ({ siteName = 'FACOM Service Desk', newEmail }: Props) => (
  <Html lang="pt-BR">
    <Head />
    <Preview>Confirme seu novo e-mail - {siteName}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={text}>Olá.</Text>
        <Text style={text}>Recebemos uma solicitação para alterar seu e-mail para <strong>{newEmail}</strong>.</Text>
        <Text style={text}>Se você não solicitou esta alteração, ignore esta mensagem.</Text>
        <Text style={footer}>FACOM F de Almeida Construções LTDA</Text>
      </Container>
    </Body>
  </Html>
)

export default EmailChangeEmail

const main = { backgroundColor: '#ffffff', fontFamily: 'sans-serif' }
const container = { padding: '20px', maxWidth: '600px' }
const text = { fontSize: '16px', color: '#333', lineHeight: '1.5' }
const footer = { fontSize: '14px', color: '#666', marginTop: '40px', borderTop: '1px solid #eee', paddingTop: '20px' }
