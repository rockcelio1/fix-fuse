/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Container, Head, Html, Preview, Text } from 'npm:@react-email/components@0.0.22'

interface Props { siteName?: string; confirmationUrl?: string }

export const InviteEmail = ({ siteName = 'FACOM Service Desk', confirmationUrl }: Props) => (
  <Html lang="pt-BR">
    <Head />
    <Preview>Você foi convidado - {siteName}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={text}>Olá.</Text>
        <Text style={text}>Você foi convidado para participar do <strong>{siteName}</strong>.</Text>
        <Text style={text}>Acesse o link abaixo para aceitar o convite:</Text>
        <Text style={text}>
          <a href={confirmationUrl}>{confirmationUrl}</a>
        </Text>
        <Text style={footer}>FACOM F de Almeida Construções LTDA</Text>
      </Container>
    </Body>
  </Html>
)

export default InviteEmail

const main = { backgroundColor: '#ffffff', fontFamily: 'sans-serif' }
const container = { padding: '20px', maxWidth: '600px' }
const text = { fontSize: '16px', color: '#333', lineHeight: '1.5' }
const footer = { fontSize: '14px', color: '#666', marginTop: '40px', borderTop: '1px solid #eee', paddingTop: '20px' }
