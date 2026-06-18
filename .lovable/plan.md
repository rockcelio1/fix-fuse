
## Escopo aprovado

1. Backend: bloquear fechamento por solicitante + auditoria + testes
2. E-mail de fechamento redesenhado + CTA "Avaliar"
3. Central de alertas in-app + editor de notificações (Email → "Conf Notificações Sistema")

Bloqueio de novo chamado: **rígido** (precisa avaliar tudo que está fechado).
Templates: **e-mail + in-app sincronizados** com placeholders.
Som no sino: **configurável por usuário**.

---

## Etapa 1 — Backend de fechamento seguro + auditoria + testes

**Migração (DB)**
- `tickets_close_audit` — tabela de auditoria de tentativas de fechamento: `ticket_id`, `actor_id`, `attempted_status`, `result` (`allowed` | `denied`), `reason`, `justification`, `created_at`. RLS: só admin/coordenador lê; insert via trigger SECURITY DEFINER.
- Função `public.can_close_ticket(_user_id, _ticket_id)` retorna boolean. Permite apenas:
  - `administrador`, `coordenador`
  - `tecnico` se `assigned_to = _user_id` ou coordena o grupo do ticket
- Trigger `BEFORE UPDATE` em `tickets` que detecta transição para status de fechamento (`fechado`, `closed`, `resolvido_fechado`):
  - Exige `closure_reason` (NOT NULL/não vazio) — caso contrário `RAISE EXCEPTION`.
  - Se `can_close_ticket` = false → loga em `tickets_close_audit` como `denied` e `RAISE EXCEPTION 'unauthorized_ticket_close'`.
  - Caso permitido → grava `closed_at = now()`, `closed_by = auth.uid()` e registra `allowed`.
- Atualiza policies de UPDATE em `tickets` para incluir cláusula `WITH CHECK` que bloqueia status fechado quando `NOT can_close_ticket`.

**UI**
- `EditRequesterDialog`/botões "Fechar Chamado" no `tickets/index.tsx` e `$ticketId.tsx` já gateados; adicionar Dialog de **dupla confirmação** com campo obrigatório de justificativa (mín. 10 caracteres) para staff autorizado.
- Mensagem amigável quando backend retornar `unauthorized_ticket_close`.

**Testes**
- `src/__tests__/ticketClose.test.ts` (vitest) cobrindo:
  - Solicitante chamando `supabase.from('tickets').update({ status: 'fechado' })` → recebe erro.
  - Técnico não atribuído → erro.
  - Técnico atribuído sem justificativa → erro.
  - Admin com justificativa → sucesso e linha em `tickets_close_audit`.
- Usa cliente service-role mockado via supabase-js de teste.

---

## Etapa 2 — E-mail de fechamento + CTA avaliação

**Backend**
- Nova função `handle_ticket_closed_notification()` chamada pelo trigger de fechamento (apenas no caminho `allowed`).
- Gera assunto: `[Chamados FACOM] Chamado #CH-000NNN fechado — sua avaliação é necessária`.
- HTML novo com:
  - Cabeçalho destacado em vermelho/amarelo: "Avaliação obrigatória".
  - Resumo: número, título, técnico responsável, motivo do fechamento, **tempo de atendimento** (`closed_at - created_at` formatado).
  - Bloco de aviso: "Você não conseguirá abrir novos chamados até avaliar este atendimento."
  - Botão CTA grande (verde) `Avaliar agora` → `https://chamado.facom.com.br/chamados/{id}/avaliar`.
  - Lista de anexos (links com signed URLs de longa duração, 30 dias).
- Enviado a solicitante **e** à equipe técnica via `enqueue_ticket_notification_email`.

**Bloqueio rígido de novo chamado**
- View `pending_evaluations_by_user(user_id)` retornando tickets fechados sem avaliação.
- RLS/trigger `BEFORE INSERT` em `tickets`: se solicitante tem avaliações pendentes, `RAISE EXCEPTION 'pending_evaluations_block'`.
- UI `tickets/new.tsx`: query `pending_evaluations` no load; se houver, mostra banner vermelho com lista clicável e desabilita o formulário.

---

## Etapa 3 — Central de alertas in-app + som configurável

**Backend**
- `system_notification_templates` (nova): `key` (ex: `ticket_commented`, `ticket_closed`, `ticket_assigned`, `ticket_status_changed`), `channel` (`email`|`in_app`), `subject`, `body_html`, `variables jsonb`, `enabled bool`, `updated_at`. Seed com templates atuais.
- `user_notification_sound_prefs`: `user_id`, `event_key`, `play_sound bool`. Default: importantes ligado.
- Triggers de ticket existentes passam a:
  1. Renderizar template via `render_notification_template(key, vars)` (função SQL com `replace()` de `{{var}}`).
  2. Inserir em `in_app_notifications` para cada destinatário com `event_key` e `metadata.play_sound = pref do usuário`.

**UI**
- `NotificationBell` já existe — estender:
  - Tocar som (Web Audio existente `audioSynth`) quando `metadata.play_sound = true` (lendo da preferência).
  - Toast persistente (requireInteraction-like) usando sonner com `duration: Infinity`.
- Realtime subscribe em `in_app_notifications` (já preparado em `cloud-realtime`).

**Editor de templates (Menu Email → aba "Conf Notificações Sistema")**
- `src/routes/admin/email/notifications-config.tsx` ou nova tab dentro da página Email existente.
- Lista os templates do banco, agrupados por evento.
- Para cada um:
  - Campo Assunto, editor HTML simples (textarea com syntax highlight básico).
  - Chips de variáveis disponíveis (`{{ticket_number}}`, `{{requester_name}}`, etc.) — clique insere no cursor.
  - **Preview** ao vivo com dados de exemplo renderizando o HTML em `<iframe sandbox>`.
  - Toggle `enabled`.
- Salvar → update na tabela, registrado em `audit_logs`.
- Botão "Restaurar padrão" por template.

---

## Detalhes técnicos

- Todas as migrações seguem GRANT → ENABLE RLS → CREATE POLICY.
- Status de fechamento detectado por enum/lookup atual; verificar `tickets.status` valores reais antes (read_query).
- Sem alterações destrutivas: tudo aditivo, com seeds idempotentes e fallback (se template não existir, usa HTML hardcoded atual).
- Edge function `send-transactional-email` já existe; templates novos passam pelo mesmo pipeline `enqueue_email`.

## Ordem de entrega

Vou implementar nesta ordem, parando para você validar entre etapas:
1. Etapa 1 (backend de fechamento + testes) — mais crítica, mexe em RLS.
2. Etapa 2 (e-mail novo + bloqueio de novo chamado).
3. Etapa 3 (sino com som + editor de templates).

Confirme para eu começar pela Etapa 1.
