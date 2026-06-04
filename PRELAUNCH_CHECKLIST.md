# Checklist de Pré-lançamento (Produção)

Este checklist contém os passos essenciais para garantir que o aplicativo esteja seguro e otimizado para produção.

## 1. Segurança e Banco de Dados (Supabase)
- [ ] **Row Level Security (RLS):** Verificar se TODAS as tabelas no esquema `public` têm RLS ativado.
- [ ] **Políticas de Acesso:** Confirmar que as políticas `SELECT`, `INSERT`, `UPDATE`, `DELETE` estão restritas a `auth.uid()` ou papéis administrativos onde aplicável.
- [ ] **Secrets:** Garantir que chaves `service_role` nunca vazem para o frontend (usar apenas em Edge Functions).
- [ ] **Backup:** Configurar backups automáticos do banco de dados no painel da Supabase.

## 2. Frontend e Performance
- [ ] **HTTPS/HSTS:** Confirmar que o domínio está usando HTTPS forçado e HSTS (Gerenciado automaticamente pela Lovable/Supabase).
- [ ] **Caching:** Verificar se os assets estáticos têm hashes no nome do arquivo (ex: `index-D8f2g3.js`).
- [ ] **Compressão:** Confirmar se arquivos `.gz` ou `.br` estão sendo servidos para reduzir o LCP.
- [ ] **Variáveis de Ambiente:** Validar se `VITE_SUPABASE_URL` e `ANON_KEY` de produção estão configuradas.

## 3. Integrações e E-mail
- [ ] **Domínio de E-mail:** Verificar se o domínio está autenticado (SPF, DKIM, DMARC) no Cloud -> Emails.
- [ ] **Templates:** Revisar os templates de e-mail de autenticação e transacionais.

## 4. Monitoramento
- [ ] **Logs:** Verificar logs das Edge Functions para erros silenciosos.
- [ ] **Analytics:** Confirmar se o rastreamento de analytics está funcionando se implementado.

## Auditoria de Segurança
Execute o seguinte comando no terminal para verificar vulnerabilidades de dependências:
```bash
npm audit
```

Para verificar o estado do banco de dados na Lovable Cloud:
Use a ferramenta `supabase--linter` e `supabase--db_health`.
