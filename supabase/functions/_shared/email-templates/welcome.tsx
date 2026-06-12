/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import {
  Body, Container, Head, Html, Preview, Text,
} from 'npm:@react-email/components@0.0.22'
import { Signature } from './Signature.tsx'

interface WelcomeEmailProps {
  name?: string
}

export const WelcomeEmail = ({
  name = 'usuário',
}: WelcomeEmailProps) => (
  <Html lang="pt-BR">
    <Head />
    <Preview>Bem-vindo ao Sistema de chamados FACOM</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={text}>Olá, {name}.</Text>
        <Text style={text}>Seu cadastro foi confirmado com sucesso.</Text>
        <Text style={text}>Agora você já pode acessar o Sistema de chamados FACOM para abrir chamados, acompanhar atendimentos e consultar a base de conhecimento.</Text>
        <Signature />
      </Container>
    </Body>
  </Html>
)

export default WelcomeEmail

const main = { backgroundColor: '#ffffff', fontFamily: 'sans-serif' }
const container = { padding: '20px', maxWidth: '560px' }
const text = { fontSize: '16px', color: '#333', lineHeight: '1.5', margin: '0 0 10px' }
const footer = { fontSize: '14px', color: '#666', marginTop: '30px', borderTop: '1px solid #eee', paddingTop: '20px' }
