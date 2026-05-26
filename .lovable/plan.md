1. **Backend - Edge Function**: 
    - Criar `supabase/functions/microsoft-graph/index.ts` para lidar com a autenticação e chamadas à Microsoft Graph API.
    - Implementar dois endpoints: `test-connection` e `import-users`.
    - Garantir que o `Client Secret` seja recuperado do banco de dados (tabela `microsoft_365_settings`) e nunca retornado ao frontend.
    - Implementar a lógica de busca de token OAuth 2.0.
    - Implementar a lógica de busca de usuários com os campos específicos.
    - Implementar a lógica de importação/atualização na tabela `profiles`.
    - Registrar histórico na tabela `microsoft_365_import_history`.

2. **Frontend - Componente de Integração**:
    - Criar `src/components/admin/MicrosoftIntegration.tsx` com o formulário de configurações e a lista de usuários para seleção.
    - Usar `react-query` para gerenciar o estado da integração e as chamadas à Edge Function.
    - Implementar máscaras e validações básicas.

3. **Frontend - Rota Administrativa**:
    - Atualizar `src/routes/admin/index.tsx` para incluir a nova aba "Integração Microsoft 365".

4. **Variáveis de Ambiente**:
    - Usar a `service_role` key dentro da Edge Function para poder atualizar os perfis dos usuários sem restrições de RLS.

Technical details:
- Edge function uses `cors` headers.
- Uses `supabase-js` with `service_role` for DB operations within the edge function.
- OAuth 2.0 `client_credentials` grant flow.
- Graph API `$select` filter for efficiency.
