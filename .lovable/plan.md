## Objetivo
Garantir que toda ação em chamado (abrir, responder, reabrir, avaliar, fechar) notifique solicitante e administrador — na tela e por e-mail — a partir de um único ponto, e adicionar uma seção de histórico no detalhe do chamado, além de diálogos de justificativa para responder e avaliar.

## 1. Centralização das notificações (backend)
- Criar função SQL `public.notify_ticket_event(p_ticket_id uuid, p_event text, p_actor uuid, p_payload jsonb)` que:
  - Resolve destinatários via `get_ticket_notification_recipients` **e sempre inclui solicitante + todos os administradores** (via `user_roles` com role `admin`).
  - Enfileira e-mail (`auth_emails`/`transactional_emails` conforme padrão atual — mesma via usada hoje por `ticket_updated`, `ticket_comment`, `ticket_reopened`, `ticket_resolved`, `ticket_closed`, `ticket_evaluated`).
  - Insere `in_app_notifications` para cada destinatário.
  - Registra linha em `ticket_history` com `action`, `actor_id`, `details` (motivo, campos, nota).
- Refatorar os triggers existentes (`tr_ticket_after_insert`, `tr_ticket_after_update`, `tr_ticket_comment_notification`, `tr_ticket_delete_notification`, gatilho de `ticket_evaluations`) para chamarem `notify_ticket_event` em vez de duplicarem a lógica de e-mail/in-app.
- Eventos padronizados: `ticket_opened`, `ticket_comment`, `ticket_reopened`, `ticket_evaluated`, `ticket_resolved`, `ticket_closed`, `ticket_updated`, `ticket_deleted`.

## 2. Seção “Atividades / Histórico” no detalhe do chamado
- Em `src/routes/tickets/$ticketId.tsx`, adicionar aba/card **Atividades** que consulta `ticket_history` (ordem desc) unido a `profiles` para exibir:
  - Ícone por ação, rótulo legível (Abertura, Comentário, Reabertura, Avaliação, Fechamento, Alteração, Exclusão).
  - Usuário, data/hora (BRT), e — quando existir em `details` — motivo, nota, campos alterados.
- Como `ticket_comments`, `ticket_evaluations`, reabertura e fechamento já gravam em `ticket_history` (após passo 1 padronizado), a seção fica automaticamente completa.
- Realtime: `supabase.channel` em `ticket_history` filtrando `ticket_id`, limpando na desmontagem.

## 3. Diálogo de resposta (comentário)
- Substituir o envio direto do comentário por um `Dialog` com `Textarea` obrigatório (mín. 5 caracteres), confirmação “Publicar resposta”.
- Ao confirmar: insert em `ticket_comments` (dispara `notify_ticket_event('ticket_comment', ...)` via trigger centralizado) → e-mail + in-app para solicitante, técnico, comentadores e administradores.
- Aplicar em `src/routes/tickets/$ticketId.tsx` (formulário de comentário atual).

## 4. Diálogo de justificativa na avaliação
- Em `src/components/tickets/TicketEvaluationForm.tsx`: adicionar campo obrigatório **Motivo/Comentário da avaliação** (mín. 10 caracteres) já dentro do fluxo de submit.
- Persistir motivo em `ticket_evaluations.comment` (coluna já existe) + nota.
- Trigger da tabela chama `notify_ticket_event('ticket_evaluated', payload={nota, motivo})` → e-mail e in-app para solicitante, técnico, comentadores e admins.

## 5. Verificação
- Rodar `bunx vitest run` nos testes tocados (`TicketEvaluationForm`, `admin.evaluations.integration`).
- Playwright: abrir chamado, comentar, reabrir, avaliar, fechar; conferir Atividades e fila `email_send_log`.

## Detalhes técnicos
- Migração: criar `notify_ticket_event` como `SECURITY DEFINER`, `search_path = public`. Ajustar triggers com `CREATE OR REPLACE`.
- Não alterar `src/integrations/supabase/client.ts`, `types.ts`, `config.toml`.
- Manter grants existentes; nenhum novo `public` table criado.
- Sem mudanças em UI fora do detalhe do chamado + `TicketEvaluationForm`.

Aprove para eu aplicar a migração e as edições de UI.