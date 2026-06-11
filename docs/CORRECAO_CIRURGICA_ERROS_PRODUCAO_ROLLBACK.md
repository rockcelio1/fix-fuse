# Plano de Rollback - Chamados FACOM

Para desfazer as alterações de emergência:

1.  **Arquivos Frontend:**
    - `git checkout src/components/issue-reports/IssueReportModal.tsx`
    - `git checkout src/routes/admin.database-health.tsx`
    - `git checkout src/routes/tickets/new.tsx`
    - `git checkout src/routes/dashboard.tsx`
    - `git checkout src/routes/admin.evaluations.tsx`

2.  **Banco de Dados:**
    - As funções criadas (`db_maint_diagnose`, etc) não afetam dados existentes. Se necessário, podem ser removidas com `DROP FUNCTION`.

3.  **Edge Functions:**
    - O deploy pode ser revertido via console do Supabase para a versão anterior se necessário.
