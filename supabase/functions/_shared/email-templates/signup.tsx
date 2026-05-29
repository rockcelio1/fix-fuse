/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import {
  Body, Container, Head, Heading, Html, Preview, Text, Section,
} from 'npm:@react-email/components@0.0.22'

interface SignupEmailProps {
  name?: string
  code?: string
}

export const SignupEmail = ({
  name = 'usuário', code,
}: SignupEmailProps) => (
  <Html lang="pt-BR">
    <Head />
    <Preview>Código de confirmação - FACOM Service Desk</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={text}>Olá, {name}.</Text>
        <Text style={text}>Seu código de confirmação é:</Text>
        <Section style={codeBox}>
          <Text style={codeStyle}>{code}</Text>
        </Section>
        <Text style={text}>Este código expira em 15 minutos.</Text>
        <Text style={text}>Se você não solicitou este cadastro, ignore esta mensagem.</Text>
        <Text style={footer}>FACOM F de Almeida Construções LTDA</Text>
      </Container>
    </Body>
  </Html>
)

export default SignupEmail

const main = { backgroundColor: '#ffffff', fontFamily: 'sans-serif' }
const container = { padding: '20px', maxWidth: '560px' }
const text = { fontSize: '16px', color: '#333', lineHeight: '1.5', margin: '0 0 10px' }
const codeBox = { backgroundColor: '#f4f4f4', padding: '10px 20px', margin: '20px 0', display: 'inline-block' }
const codeStyle = { fontSize: '24px', fontWeight: 'bold' as const, color: '#000' }
const footer = { fontSize: '14px', color: '#666', marginTop: '30px', borderTop: '1px solid #eee', paddingTop: '20px' }
