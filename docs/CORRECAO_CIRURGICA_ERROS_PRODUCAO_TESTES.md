# Protocolo de Testes - Chamados FACOM

### Testes Manuais Obrigatórios
1. **Novo Chamado**
   - Acessar /chamados/novo
   - Preencher dados e clicar em Enviar.
   - Verificar se o ticket é criado e se há redirecionamento.
   
2. **Relatar Problema**
   - Clicar no botão de alerta (inferior esquerdo).
   - Preencher relato e anexar imagem.
   - Verificar mensagem de sucesso.

3. **Saúde do Banco**
   - Acessar /admin/database-health.
   - Verificar se o gráfico de "Tamanho total" carrega.
   - Acessar aba "Pendências" e verificar status das Edge Functions.

4. **Dashboard**
   - Verificar se os cards de contagem carregam sem "congelar" a tela.
