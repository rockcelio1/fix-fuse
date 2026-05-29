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
      Service Desk / Tecnologia da Informação<br />
      E-mail: <Link href="mailto:cpd@facom.com.br" style={link}>cpd@facom.com.br</Link><br />
      Telefone: (27) 3145-3386
    </Text>

    <Img 
      src="https://i.ibb.co/j9FS9xx4/IMAGEM-ASSINATURA.png" 
      alt="Assinatura FACOM" 
      width="760" 
      style={image}
    />

    <Section style={linksSection}>
      <Text style={linkText}>
        E-mail: <Link href="mailto:cpd@facom.com.br" style={link}>cpd@facom.com.br</Link> | 
        WhatsApp: <Link href="https://wa.me/5527999220732" style={link}>Chamar no WhatsApp</Link>
      </Text>
    </Section>

    <Text style={automatico}>
      Este é um e-mail automático. Não responda diretamente esta mensagem.<br />
      Para acompanhar sua solicitação, acesse o sistema Chamados FACOM.
    </Text>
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

export default Signature
