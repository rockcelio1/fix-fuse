
# FACOM Service Desk — Plano de Implementação

Sistema ITSM corporativo completo (chamados, SLA, ativos, base de conhecimento, dashboards e administração) com React + TypeScript + Tailwind + shadcn/ui no frontend e Lovable Cloud (Supabase: Postgres + Auth + Storage + RLS) no backend.

Dado o tamanho do escopo, vamos entregar em **fases incrementais**, cada fase totalmente funcional antes de seguir para a próxima. Isso evita um "big bang" instável e permite validar o visual/fluxo cedo.

---

## Visão geral da arquitetura

- **Frontend**: TanStack Start (já é o stack do template), Tailwind, shadcn/ui, Recharts para gráficos, lucide-react para ícones, react-hook-form + zod para formulários.
- **Backend**: Lovable Cloud (Supabase) — Postgres, Auth (email/senha), Storage (anexos), RLS em todas as tabelas.
- **Identidade visual**: corporativa, limpa, sidebar fixa com ícones, topbar com busca/notificações/usuário, modo claro/escuro, badges de status/prioridade, sem qualquer referência ao GLPI.
- **Permissões**: papéis em tabela separada `user_roles` (enum `solicitante | tecnico | coordenador | administrador`) + função `has_role()` SECURITY DEFINER para evitar recursão em RLS.

---

## Fases de entrega

### Fase 1 — Fundação (esta entrega)
1. Ativar Lovable Cloud.
2. Criar **design system** (tokens em `src/styles.css`, paleta corporativa, dark mode).
3. Criar **schema completo** do banco com todas as tabelas, enums, FKs, RLS, GRANTs, trigger de criação de profile, função `has_role`.
4. Criar **seed** (1 admin, 2 técnicos, 3 solicitantes, departamentos, categorias, SLAs, alguns chamados/ativos/artigos de exemplo).
5. Implementar **Auth** (login, recuperação de senha, redirecionamento por perfil) e **layout app** (sidebar + topbar + rotas protegidas por papel).
6. **Dashboard** com KPIs e gráficos lendo dados reais.

### Fase 2 — Chamados (núcleo do produto)
- Tela "Novo chamado" com todos os campos, anexos via Supabase Storage, rascunho, geração de número `CHM-AAAA-000001` (sequence por ano).
- "Meus chamados" e "Lista geral" com busca, filtros laterais e tabela.
- **Detalhe do chamado**: timeline, comentários públicos, notas internas (ocultas para solicitante), histórico, anexos, alteração de status, atribuição, registro de solução, encerramento, reabertura, avaliação.
- **Kanban** por status com drag-and-drop.
- Cálculo e exibição de **SLA** (resposta/resolução, tempo restante, barra de progresso, alerta de vencimento) via campos calculados + view.

### Fase 3 — Ativos e Base de Conhecimento
- CRUD de ativos + tipos, vínculo com chamados, histórico do ativo.
- Artigos com categorias, tags, anexos, busca, avaliação "foi útil?", sugestão de artigos ao abrir chamado (match por categoria/palavras-chave).

### Fase 4 — Administração e Relatórios
- Telas admin: usuários, perfis/papéis, departamentos, grupos técnicos, categorias/subcategorias, SLAs, parâmetros, **audit_logs**.
- Relatórios com filtros + exportação CSV.
- Notificações in-app (sino na topbar) via tabela `notifications` + realtime do Supabase.

---

## Detalhes técnicos

### Tabelas (schema `public`)
`profiles`, `user_roles` (separada, com enum `app_role`), `departments`, `technical_groups`, `user_groups`, `ticket_categories`, `ticket_subcategories`, `tickets`, `ticket_comments`, `ticket_internal_notes`, `ticket_attachments`, `ticket_history`, `ticket_sla` (config por prioridade), `assets`, `asset_types`, `knowledge_articles`, `knowledge_categories`, `article_feedback`, `notifications`, `audit_logs`, `app_settings`.

Enums: `app_role`, `ticket_status` (novo, triagem, atribuido, em_atendimento, aguardando_solicitante, aguardando_fornecedor, resolvido, fechado, cancelado), `ticket_priority` (baixa, media, alta, critica), `ticket_impact`, `ticket_urgency`, `asset_status`.

### RLS — resumo das policies
- `tickets` SELECT: solicitante vê os próprios; técnico vê os atribuídos a ele ou ao seu grupo; coordenador vê os grupos que coordena; admin vê tudo (`has_role(auth.uid(),'administrador')`).
- `ticket_internal_notes`: SELECT/INSERT apenas para técnicos/coordenadores/admin.
- `ticket_attachments`: SELECT só para quem pode ver o chamado pai.
- Bucket Storage `ticket-attachments` privado, com policies espelhando o acesso ao chamado.
- `audit_logs`: SELECT apenas admin; INSERT via trigger.

### SLA
Tabela `ticket_sla` parametrizável (defaults: baixa 24/72h, média 8/48h, alta 4/24h, crítica 1/8h). Em `tickets` armazenamos `response_due_at` e `resolution_due_at` ao criar/alterar prioridade. View `tickets_with_sla` calcula tempo restante e status (no_prazo / em_risco / vencido).

### Numeração de chamados
Sequence anual + trigger `BEFORE INSERT` gerando `CHM-YYYY-NNNNNN`.

### Stack frontend extra
`recharts` (gráficos), `@dnd-kit/core` (kanban), `date-fns` (datas/SLA), `papaparse` (export CSV).

---

## O que entra na Fase 1 (próxima execução após aprovação)

Arquivos/migrações criados:
- Migração SQL: enums, todas as tabelas, FKs, sequence, triggers (profile auto-create, audit, numeração), função `has_role`, RLS + GRANTs em todas as tabelas, bucket Storage + policies, seed.
- `src/styles.css` redesenhado (paleta corporativa azul-grafite + acentos por prioridade, dark mode).
- Rotas: `/login`, `/recuperar-senha`, `/_authenticated` (layout com sidebar/topbar), `/dashboard`.
- Componentes: `AppSidebar`, `AppTopbar`, `RoleGuard`, cards de KPI, gráficos do dashboard.
- Hook `useCurrentUser` (profile + roles).

Critério de aceite da Fase 1: login funciona com os usuários do seed, cada papel cai na home correta, dashboard mostra números reais vindos do seed, RLS ativa e testada.

---

## Confirmações antes de começar

Vou assumir os defaults abaixo, salvo objeção:
- Idioma da interface: **Português (Brasil)**.
- Autenticação: **email/senha** (sem Google neste primeiro momento — pode ser adicionado depois).
- Usuários do seed terão senha padrão `Facom@2025` e e-mails fictícios `@facom.local` (você troca depois pelo admin).
- "FACOM" aparece como nome do produto em toda a UI.

Se algo divergir, me avise antes de aprovar. Caso contrário, ao aprovar este plano eu inicio pela Fase 1.
