/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Hr, Text, Link, Img, Section } from 'npm:@react-email/components@0.0.22'

export const Signature = () => (
  <>
    <Hr style={hr} />
    
    <Text style={atenciosamente}>
      Atenciosamente,
    </Text>

    <Text style={info}>
      <strong>FACOM F de Almeida Construções LTDA</strong><br />
      Service Desk / Tecnologia da Informação
    </Text>

    <Img 
      src="https://i.ibb.co/j9FS9xx4/IMAGEM-ASSINATURA.png" 
      alt="Assinatura FACOM" 
      width="760" 
      style={image}
    />

    <Section style={linksSection}>
      <Text style={linkText}>
        E-mail para contato: <Link href="mailto:cpd@facom.com.br" style={link}>cpd@facom.com.br</Link><br />
        WhatsApp: (27) 99922-0732
      </Text>
    </Section>

    <Text style={automatico}>
      Este é um e-mail automático. Não responda diretamente esta mensagem.<br />
      Para acompanhar sua solicitação, acesse o sistema Chamados FACOM.
    </Text>

    <Section style={credit}>
      <Text style={creditText}>
        Sistema Desenvolvido por Celio (27) 99922-0732
      </Text>
    </Section>
  </>
)

const hr = { border: 'none', borderTop: '1px solid #e5e7eb', margin: '24px 0' }
const atenciosamente = { fontSize: '14px', color: '#111827', margin: '0 0 8px 0' }
const info = { fontSize: '14px', color: '#111827', margin: '0', lineHeight: '1.4' }
const image = { display: 'block', width: '100%', maxWidth: '760px', height: 'auto', border: '0', marginTop: '16px' }
const linksSection = { marginTop: '8px' }
const linkText = { fontSize: '14px', color: '#111827', margin: '0' }
const link = { color: '#2563eb', textDecoration: 'underline' }
const automatico = { fontSize: '12px', color: '#6b7280', marginTop: '16px', lineHeight: '1.4' }
const credit = {
  marginTop: '20px',
  textAlign: 'center' as const,
}
const creditText = {
  display: 'inline-block',
  fontSize: '13px',
  fontWeight: 700 as const,
  padding: '8px 18px',
  borderRadius: '999px',
  border: '2px solid #E97524',
  background: 'linear-gradient(90deg,#E97524 0%,#F5A623 50%,#3b82f6 100%)',
  WebkitBackgroundClip: 'text' as const,
  backgroundClip: 'text' as const,
  WebkitTextFillColor: 'transparent' as const,
  color: '#E97524',
  margin: '0 auto',
  letterSpacing: '0.3px',
}

export default Signature
