## Objetivo

Entregar em 3 etapas (uma por commit), conforme escolhido:

1. Alertas de novos chamados no sino e na central de alertas.
2. Som + alerta visual persistente para administradores e técnicos (toca ao logar mesmo se o chamado foi aberto offline).
3. Dashboard com gráficos 3D em rotação automática.

---

## Etapa 1 — Sino + Central de Alertas

**Frontend (`src/components/NotificationBell.tsx`, `src/hooks/use-notification-system.ts`)**

- Já existe canal realtime de `in_app_notifications`. Vou:
  - Garantir que toda criação de ticket gere uma `in_app_notification` do tipo `ticket_created` para cada administrador e técnico (ver backend abaixo).
  - No sino, exibir badge com contagem de não-lidas filtradas para `ticket_created`.
  - Na central de alertas (NotificationPortal/lista), ao clicar no item:
    - Marcar como lida (`read_at = now()`) → remove da central.
    - Navegar para `/tickets/$ticketId`.

**Backend (migration + trigger)**

- Trigger `AFTER INSERT ON public.tickets`: para cada usuário com role `administrador` ou `tecnico` em `user_roles`, inserir registro em `in_app_notifications` com `type='ticket_created'`, payload `{ ticket_id, title, requester_name }`, `read_at = null`.
- Garantir RLS já existente cobre leitura/atualização própria.

---

## Etapa 2 — Som + alerta visual persistente

**Comportamento**

- Notificações `ticket_created` com `read_at = null` ficam "pendentes" no banco. Quando o admin/técnico loga:
  - Hook `use-notification-system` busca pendentes no mount.
  - Para cada pendente "nunca tocada": toca `public/sounds/alert.mp3` (respeitando `user_notification_sound_prefs`) e mostra toast/portal visual.
  - Marca campo novo `notified_at` (NÃO `read_at`) para não tocar de novo no próximo login. O alerta visual continua até o usuário clicar.

**Migration**

- `ALTER TABLE in_app_notifications ADD COLUMN notified_at timestamptz`.

**Frontend**

- Em `use-notification-system.ts`:
  - Ao montar, buscar `where read_at is null and notified_at is null and type='ticket_created'`.
  - Tocar som, exibir toast, então UPDATE `notified_at = now()`.
  - Manter listener realtime para tocar som em tempo real quando estiver online.

---

## Etapa 3 — Dashboard com gráficos 3D rotativos

**Bibliotecas**

- Instalar `echarts` + `echarts-gl` + `echarts-for-react` (3D nativo, rotação automática via `autoRotate: true`).

**Refactor `src/routes/dashboard.tsx`**

- Substituir os gráficos Recharts atuais por componentes `<ReactECharts option={...} />` em 3D:
  - Bar3D para volume de chamados por status.
  - Bar3D para chamados por categoria.
  - Pie/Surface3D para distribuição por prioridade.
  - Line3D para evolução temporal.
- Cada gráfico com `globe`/`grid3D` configurado com `viewControl.autoRotate = true` e `autoRotateSpeed = 10`.
- Manter dados, filtros e cache atuais — só troca a camada de visualização.

**Aviso ao usuário:** gráficos 3D são mais pesados e menos legíveis para análise precisa; manterei tooltips 2D ao passar o mouse para leitura de valores.

---

## Detalhes técnicos

- Tabelas tocadas: `in_app_notifications` (nova coluna), `tickets` (novo trigger), `user_roles` (somente leitura no trigger).
- Sem alterações em auth, RLS de tickets, ou edge functions existentes.
- Sem mudança nos serviços de e-mail.
- Migration única para etapa 1+2 (trigger + coluna `notified_at`) para reduzir round-trips.
- Etapa 3 isolada (apenas frontend + dependências).

## Ordem de execução

1. Migration (trigger + coluna).
2. Ajuste em `use-notification-system.ts` e `NotificationBell.tsx`.
3. Instalar echarts/echarts-gl e refazer dashboard.

Posso prosseguir?
