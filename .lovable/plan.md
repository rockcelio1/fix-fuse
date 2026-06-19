# Plano — SLA por Urgência com IA, Expediente e Configuração Admin

Implementação **aditiva** (sem destruir nada existente), em Preview, atrás de feature flags. Nenhuma publicação automática.

## Escopo

Adicionar módulo de SLA com 4 urgências (Baixa/Média/Alta/Crítica), campo obrigatório no formulário de chamado, classificação por IA, pop-up para Alta/Crítica, cálculo de prazo em horário comercial, tela administrativa de configuração e auditoria.

## Entregas

### 1. Banco de dados (migração aditiva)
Novas tabelas:
- `sla_urgency_levels` — key, nome, descrição, cor, sla_hours, ativo, ordem, legenda
- `sla_business_hours` — dia_semana, hora_inicio, hora_fim, ativo
- `sla_holidays` — data, descrição (estrutura para futuro)
- `sla_settings` — flags globais (IA habilitada, confiança mínima, pop-up obrigatório, recalcular ao alterar, notificar solicitante)
- `sla_audit_logs` — ticket_id, user_id, admin_user_id, evento, old_urgency, new_urgency, old_due_at, new_due_at, source, ai_confidence, reason, timestamp

Colunas aditivas em `tickets` (todas nullable, sem default destrutivo):
- urgency, urgency_label, urgency_color
- sla_hours, sla_due_at, sla_started_at, sla_status
- sla_calculated_using_business_hours
- urgency_selected_by, urgency_selected_source, urgency_ai_confidence, urgency_ai_reason
- urgency_user_confirmed_high_priority
- urgency_admin_reviewed, urgency_admin_changed_by, urgency_admin_changed_at, urgency_admin_change_reason

Seeds:
- Urgências: Baixa (verde, 32h), Média (amarelo, 16h), Alta (laranja, 8h), Crítica (vermelho, 2h)
- Expediente: Seg-Qui 07:15-17:00, Sex 07:15-16:00, Sáb/Dom inativo
- Settings padrão: IA on, confiança mínima 0.70, pop-up on, recalcular on

RLS: leitura para `authenticated`; escrita em `sla_*` apenas para admins via `has_role`. GRANTs explícitos.

### 2. Edge Functions
- `sla-classify-urgency` — recebe título/descrição/categoria/subcategoria, chama Lovable AI (`google/gemini-3-flash-preview`) com prompt definido, retorna JSON `{urgency, urgency_key, confidence, summary, reason, impact_detected, suggested_sla_hours}`. Usa `Output.object` (Zod) do AI SDK.
- `sla-recalculate` — recebe ticket_id e nova urgência; recalcula `sla_due_at` respeitando expediente.

### 3. Serviços/Hooks front
- `src/services/slaService.ts` — CRUD de urgências, expediente, settings; cálculo de SLA em horário útil (pausa fora do expediente, pula sáb/dom/feriados); chamada à edge function de IA.
- `src/hooks/useSlaConfig.ts` — carrega urgências, expediente, settings.
- `src/hooks/useUrgencyClassifier.ts` — debounced AI call em título+descrição.

### 4. UI — Formulário de chamado
- Campo **Urgência** obrigatório (Select com 4 opções).
- Indicador circular com borda grossa pulsante na cor da urgência (respeita `prefers-reduced-motion`).
- Badge "Urgência sugerida por IA" quando aplicada automaticamente (confiança ≥ 0.70).
- Mensagem amigável quando IA não tem confiança suficiente.
- Validação de envio: "Selecione a urgência do chamado para continuar."
- **Pop-up obrigatório** ao escolher Alta/Crítica, com botões "Voltar e revisar" / "Confirmar urgência".
- Legenda abaixo do campo com as 4 cores e descrições.

### 5. Exibição da urgência
Aplicar badge colorido em:
- Lista de chamados
- Detalhe do chamado
- Painel administrativo / dashboard
- Notificações in-app

Status SLA visual: Dentro do prazo / Próximo do vencimento / Vencido / Pausado / Aguardando / Em atendimento / Finalizado.

### 6. Tela admin `/admin/sla`
Visível apenas para administradores (guard via `useUserRole`). Acrescentar item no menu Configurações com `<NewBadge featureKey="sla_module" />`.

Abas:
- **Urgências**: editar nome, cor, sla_hours, descrição, ordem, ativo.
- **Expediente**: editar horários por dia da semana; ativar/desativar dias.
- **Geral**: IA on/off, confiança mínima, pop-up obrigatório, permitir usuário alterar IA, recalcular ao alterar urgência, notificar solicitante.
- **Auditoria**: lista de eventos SLA com filtros (urgência, evento, data).

Administrador pode alterar urgência de chamado existente com motivo obrigatório → grava em `sla_audit_logs` e recalcula `sla_due_at`.

### 7. Cálculo de SLA em horário comercial
Função pura `calculateSlaDueDate(startAt, slaHours, businessHours, holidays)`:
- Se aberto fora do expediente, início = próximo horário útil.
- Consome horas dentro de cada janela de expediente; pausa ao fim e continua no próximo dia útil.
- Pula sáb/dom/feriados.
- Testes unitários para os cenários do prompt (seg 16:00 + 2h → ter 08:15; sex 15:30 + 2h → seg 08:45; abertura fora do expediente).

### 8. Notificações
Reuso do sistema existente. Disparar (sem travar abertura se falhar):
- Chamado Alta/Crítica aberto → admins/técnicos
- SLA próximo do vencimento / vencido
- Admin alterou urgência → solicitante (se setting ligado)

### 9. Feature flags (.env)
```
VITE_ENABLE_SLA_MODULE=true
VITE_ENABLE_SLA_BUSINESS_HOURS=true
VITE_ENABLE_AI_URGENCY_CLASSIFICATION=true
VITE_ENABLE_SLA_ADMIN_CONFIG=true
VITE_ENABLE_SLA_URGENCY_POPUP=true
VITE_ENABLE_SLA_COLOR_BLINK=true
VITE_ENABLE_SLA_AUDIT_LOGS=true
```
Flag off = comportamento atual preservado.

### 10. Documentação
- `docs/SLA_URGENCIA_CONFIGURAVEL.md`
- `docs/SLA_URGENCIA_CONFIGURAVEL_CHANGELOG.md`
- `docs/SLA_URGENCIA_CONFIGURAVEL_ROLLBACK.md`
- `docs/SLA_URGENCIA_CONFIGURAVEL_TESTES.md`

## Detalhes técnicos

- **Stack**: React + Tailwind + shadcn, Supabase (Cloud), Edge Functions Deno, AI SDK + Lovable AI Gateway.
- **Segurança**: roles via `user_roles` + `has_role`; RLS em todas as tabelas novas; GRANTs explícitos por tabela.
- **Compatibilidade**: chamados antigos ficam com urgência nula; UI exibe "—" e não força backfill.
- **Animação**: classe CSS `animate-sla-pulse` com `@media (prefers-reduced-motion: reduce)` desativando.
- **NOVO badge**: adicionar entrada em `system_feature_releases` para `sla_module`, `sla_admin_config` e item de menu.

## Rollback
1. Desligar flags no `.env` → UI volta ao estado anterior.
2. Migração reversa documentada (drop das tabelas `sla_*` e colunas aditivas em `tickets`).
3. Nenhum dado existente é tocado — apenas colunas adicionadas.

## Entrega
Tudo em Preview, sem publicar. Lista de arquivos, evidências de teste e guia de rollback no documento final.

## Pergunta antes de executar
Posso prosseguir em **duas fases** para reduzir risco?
- **Fase A**: Migração + seeds + tela admin `/admin/sla` + campo Urgência obrigatório + cores/legenda/pop-up + cálculo em horário comercial.
- **Fase B**: Edge function de IA + classificação automática + auditoria avançada + notificações SLA.

Ou prefere executar tudo em uma única entrega?
