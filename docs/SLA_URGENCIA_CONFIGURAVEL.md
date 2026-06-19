# Módulo SLA por Urgência

## Objetivo
Controle de SLA por urgência com 4 níveis (Baixa, Média, Alta, Crítica), classificação por IA,
pop-up de confirmação para Alta/Crítica, cálculo em horário comercial e configuração admin.

## Tabelas (todas aditivas, nenhuma existente foi alterada destrutivamente)
- `sla_urgency_levels` — níveis configuráveis (nome, cor, sla_hours, legenda, ordem, ativo)
- `sla_business_hours` — expediente por dia da semana
- `sla_holidays` — feriados (estrutura para uso futuro)
- `sla_settings` — flags globais (IA, pop-up, recalcular)
- `sla_audit_logs` — auditoria de eventos
- Colunas aditivas em `tickets`: urgency, urgency_label, urgency_color, sla_hours, sla_due_at, sla_started_at, sla_status, sla_calculated_using_business_hours, urgency_selected_by, urgency_selected_source, urgency_ai_confidence, urgency_ai_reason, urgency_user_confirmed_high_priority, urgency_admin_reviewed, urgency_admin_changed_by, urgency_admin_changed_at, urgency_admin_change_reason

## Tempos padrão (configuráveis em /admin/sla)
- Baixa: 32h úteis (verde #22c55e)
- Média: 16h úteis (amarelo #eab308)
- Alta: 8h úteis (laranja #f97316)
- Crítica: 2h úteis (vermelho #ef4444)

## Expediente padrão
- Segunda a quinta: 07:15–17:00
- Sexta: 07:15–16:00
- Sábado/Domingo: inativo

## Cálculo em horário útil
Função `calculateSlaDueDate(startedAt, slaHours, businessHours, holidays)` em
`src/services/slaService.ts`. Consome horas apenas dentro do expediente; pausa fora
do expediente e continua no próximo dia útil; pula sáb/dom/feriados.

## Edge Function de IA
`supabase/functions/sla-classify-urgency/index.ts` — recebe `title`, `description`,
`categoryName`, `subcategoryName` e usa Lovable AI Gateway (modelo
`google/gemini-3-flash-preview`) para retornar:
```json
{
  "success": true,
  "urgency": "Alta",
  "urgency_key": "alta",
  "confidence": 0.87,
  "summary": "...",
  "reason": "...",
  "impact_detected": "...",
  "suggested_sla_hours": 8
}
```

## Feature flags
```
VITE_ENABLE_SLA_MODULE=true
VITE_ENABLE_SLA_BUSINESS_HOURS=true
VITE_ENABLE_AI_URGENCY_CLASSIFICATION=true
VITE_ENABLE_SLA_ADMIN_CONFIG=true
VITE_ENABLE_SLA_URGENCY_POPUP=true
VITE_ENABLE_SLA_COLOR_BLINK=true
VITE_ENABLE_SLA_AUDIT_LOGS=true
```

## Permissões
- Usuário comum: vê e seleciona urgência no formulário, recebe sugestão da IA, confirma pop-up.
- Administrador: acessa `/admin/sla`, altera níveis, expediente, configurações; pode alterar a
  urgência de chamados existentes com motivo (gera entrada em `sla_audit_logs`).

## Rollback
1. Definir as feature flags como `false` no `.env` → UI volta ao estado anterior.
2. Para reversão completa do schema, executar (apenas se necessário, em janela controlada):
   ```sql
   DROP TABLE IF EXISTS public.sla_audit_logs;
   DROP TABLE IF EXISTS public.sla_settings;
   DROP TABLE IF EXISTS public.sla_holidays;
   DROP TABLE IF EXISTS public.sla_business_hours;
   DROP TABLE IF EXISTS public.sla_urgency_levels;
   ALTER TABLE public.tickets DROP COLUMN IF EXISTS urgency, /* ...demais colunas... */;
   ```
3. Nenhum dado de chamado existente é alterado.
