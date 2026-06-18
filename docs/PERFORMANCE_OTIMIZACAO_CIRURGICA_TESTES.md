# Testes — Otimização Cirúrgica de Performance

## Etapa 1 — Checklist de regressão

Validar em **Preview** antes de publicar:

### Funcional
- [ ] Login com e-mail/senha funciona
- [ ] Login SSO FACOM funciona
- [ ] Recuperação de senha funciona
- [ ] Dashboard abre e mostra dados
- [ ] Abrir novo chamado funciona
- [ ] Comentar em chamado funciona
- [ ] Anexar arquivo funciona
- [ ] Disparo de e-mail funciona
- [ ] Notificações chegam no sino
- [ ] F5 funciona em qualquer rota
- [ ] Mobile (320px–768px) navega normalmente

### Específico da Etapa 1
- [ ] Página **/admin/audit**: ao clicar em "Marcar como Resolvido" em um alerta de segurança, o alerta some da lista **sem** recarregar a página, mantendo rolagem e filtros.
- [ ] Console exibe `[perf]` apenas se `VITE_ENABLE_PERFORMANCE_LOGS=true`.
- [ ] Definir `VITE_ENABLE_PERFORMANCE_OPTIMIZATION=false` no `.env` faz `logPerf()` parar de imprimir e o sistema continua funcionando normalmente.

### Banco
- [ ] Nenhuma tabela foi criada
- [ ] Nenhuma tabela foi apagada
- [ ] Nenhuma migration executada nesta etapa
- [ ] Contagem de registros em `tickets`, `profiles`, `security_alerts` permanece igual ao baseline

## Testes automatizados existentes
```
bunx vitest run
```
Continuam passando (5/5 — `src/lib/dashboard-cache.test.ts`).
