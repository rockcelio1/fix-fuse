# Roteiro de Testes - Notificações e Avaliação

## 1. Teste de Notificação para Admin
- **Ator:** Solicitante (qualquer e-mail exceto cpd@facom.com.br)
- **Ação:** Abrir um novo chamado.
- **Verificação (Admin cpd@facom.com.br):**
  - Deve ouvir um bipe de notificação.
  - Deve ver um alerta visual no centro da tela.
  - O sino deve mostrar o contador incrementado.

## 2. Teste de Notificação para Solicitante
- **Ator:** Administrador
- **Ação:** Adicionar um comentário em um chamado aberto.
- **Verificação (Solicitante):**
  - Deve ouvir um bipe de notificação.
  - Deve ver o alerta visual com o título e conteúdo da notificação.

## 3. Teste de Idempotência (F5)
- **Ação:** Receber uma notificação sonora, clicar em "OK", e atualizar a página (F5).
- **Verificação:**
  - O som **NÃO** deve tocar novamente na recarga.

## 4. Teste de Bloqueio por Avaliação
- **Ator:** Solicitante com chamado recém-resolvido.
- **Ação:** Acessar `/chamados/novo`.
- **Verificação:**
  - O botão "Abrir chamado direto" no modal de IA deve mostrar erro ao ser clicado.
  - O botão final "ENVIAR CHAMADO" deve estar desabilitado com o texto "BLOQUEADO — AVALIAÇÃO PENDENTE".
  - Um toast de erro deve aparecer com o botão "Avaliar chamado agora".

## 5. Teste de Fluxo de Avaliação
- **Ação:** Clicar em "Avaliar chamado agora" no bloqueio.
- **Verificação:**
  - Deve ser redirecionado para a página do chamado resolvido.
  - Um painel de avaliação deve estar visível acima dos comentários.
  - Após preencher nota, comentário (5+ palavras) e marcar como "Sim", enviar.
  - Voltar para `/chamados/novo` -> O bloqueio deve ter sumido.
