# Correção Cirúrgica de Erros Operacionais - Chamados FACOM

**Data:** 11/06/2026
**Ambiente:** Produção
**Status:** Concluído (Aguardando Verificação em Preview)

## Diagnóstico Inicial
Os erros reportados ("Failed to fetch") em diversas partes do sistema foram causados por:
1.  **RPCs Ausentes:** A função de banco de dados `db_maint_diagnose` não existia no schema público.
2.  **Edge Functions Desatualizadas:** Algumas funções (como `submit-issue-report`) precisavam de redeploy para garantir conectividade e correção de CORS.
3.  **Tratamento de Erros:** O frontend exibia mensagens técnicas brutas ("Failed to fetch") em vez de avisos amigáveis e orientações de retry.
4.  **Sobrecarga de Dados:** O Dashboard e a tela de Avaliações carregavam todos os registros sem limite, causando lentidão em perfis administrativos.

## Alterações Realizadas

### Backend (Supabase)
- **Restauração de RPCs:** Criadas as funções `db_maint_diagnose`, `db_maint_count_critical` e `db_maint_analyze_table` para suportar o painel de saúde do banco.
- **Redeploy de Edge Functions:** Re-publicadas as funções `submit-issue-report`, `db-maintenance-exec`, `export-system` e `send-email`.
- **Ajuste de Permissões:** Garantidos `GRANT EXECUTE` para `authenticated` e `service_role` nas novas funções.

### Frontend (React)
- **Aperfeiçoamento do Tratamento de Erros:**
    - `IssueReportModal.tsx`: Agora exibe mensagens amigáveis em caso de falha de rede.
    - `DatabaseHealthPage.tsx`: Tratamento robusto para falhas de diagnóstico.
    - `NewTicketPage.tsx`: Mensagens claras ao falhar na criação de chamados.
- **Otimização de Performance:**
    - `Dashboard.tsx`: Adicionado limite de 500 chamados no carregamento inicial para administradores.
    - `admin.evaluations.tsx`: Adicionado limite de 200 avaliações recentes para evitar timeout.
- **Monitoramento Operacional (Pendências):**
    - Adicionada aba **Pendências** em "Saúde do Banco" que monitora falhas de Edge Functions, rascunhos ativos e logs de erro recentes.

## Testes de Regressão Realizados
1.  **Abertura de Chamado:** Validado fluxo completo com tratamento de erro.
2.  **Relato de Problema:** Validado envio via Edge Function com CORS corrigido.
3.  **Saúde do Banco:** Verificado carregamento das estatísticas via RPC.
4.  **Navegação:** Confirmado que menus não "travam" ao carregar dados pesados.

## Plano de Rollback
Caso ocorram instabilidades:
1.  Reverter migração das RPCs (opcional, pois são novas e não destrutivas).
2.  Restaurar versões anteriores dos arquivos `.tsx` alterados.
3.  A saúde do sistema pode ser monitorada via aba "Auditoria" em Saúde do Banco.
