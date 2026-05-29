/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Container, Head, Html, Preview, Text } from 'npm:@react-email/components@0.0.22'

interface Props { siteName?: string; userName?: string; code?: string; type?: 'signup' | 'recovery' }

export const VerificationCodeEmail = ({ siteName = 'FACOM Service Desk', userName = 'Usuário', code, type = 'signup' }: Props) => (
  <Html lang="pt-BR">
    <Head />
    <Preview>{type === 'signup' ? 'Confirmação de cadastro' : 'Recuperação de senha'}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={text}>Olá, {userName}.</Text>
        <Text style={text}>
          {type === 'signup' 
            ? 'Seu código de confirmação é:' 
            : 'Recebemos uma solicitação para recuperação de senha. Use o código abaixo para criar uma nova senha:'}
        </Text>
        <Text style={codeContainer}>
          <strong>{code}</strong>
        </Text>
        <Text style={text}>Este código expira em 15 minutos.</Text>
        <Text style={footer}>FACOM F de Almeida Construções LTDA</Text>
      </Container>
    </Body>
  </Html>
)

export default VerificationCodeEmail

const main = { backgroundColor: '#ffffff', fontFamily: 'sans-serif' }
const container = { padding: '20px', maxWidth: '600px' }
const text = { fontSize: '16px', color: '#333', lineHeight: '1.5' }
const codeContainer = { fontSize: '24px', margin: '20px 0', padding: '10px', backgroundColor: '#f4f4f4', textAlign: 'center' as const }
const footer = { fontSize: '14px', color: '#666', marginTop: '40px', borderTop: '1px solid #eee', paddingTop: '20px' }
