## Escopo

Quatro frentes interligadas no módulo de chamados:

1. Validação/normalização no cadastro de **categorias** e **subcategorias** (impedir duplicidades + corrigir typos comuns).
2. **Filtros por categoria e subcategoria** na lista geral de chamados (sem perder desempenho).
3. Ajustar o **formulário de Novo chamado** para selecionar a subcategoria corretamente dentro da categoria, persistindo no banco.
4. **Administração completa de subcategorias** (criar, editar, desativar) por categoria.

---

## 1. Normalização e antiduplicidade (banco)

Migração única:

- Função `public.normalize_category_name(text)`:
  - `trim`, colapsa espaços, *title-case*.
  - Tabela de correções comuns (dicionário pt-BR): `trinemsanto`/`trinemsanto`/`treinemento` → `Treinamento`, `usuario` → `Usuário`, `informatica` → `Informática`, `inicial` mantém, etc.
  - Implementada como `regexp_replace` encadeado + `unaccent`-aware (sem dependência de extensão: lookup manual em CTE).
- Triggers `BEFORE INSERT OR UPDATE` em `ticket_categories` e `ticket_subcategories` que aplicam a função em `NEW.name`.
- Índice único *case-insensitive* adicional:
  - `CREATE UNIQUE INDEX ticket_categories_name_ci_uidx ON public.ticket_categories (lower(name));`
  - `CREATE UNIQUE INDEX ticket_subcategories_cat_name_ci_uidx ON public.ticket_subcategories (category_id, lower(name));`
- Dedupe prévio: script de migração consolida duplicatas existentes (move FKs `tickets.category_id`/`subcategory_id` para a versão canônica e remove duplicadas).

UI (frontend) já recebe nome normalizado; toast informa quando houve correção automática (compara o que o usuário digitou com o retornado pelo `RETURNING name`).

---

## 2. Filtros de categoria/subcategoria na lista de chamados

Arquivo: `src/routes/tickets/index.tsx` (+ `DashboardFilters` se aplicável).

- Adicionar dois `Select` (Categoria, Subcategoria) no painel de filtros já existente.
- Subcategoria depende da categoria selecionada (carrega via `useQuery` com `enabled: !!categoryId`, `staleTime: 5min`).
- Query Supabase já filtrada server-side por `eq("category_id", …)` / `eq("subcategory_id", …)` — evita filtrar em memória.
- Índices de suporte (migração):
  - `CREATE INDEX IF NOT EXISTS tickets_category_id_idx ON public.tickets(category_id);`
  - `CREATE INDEX IF NOT EXISTS tickets_subcategory_id_idx ON public.tickets(subcategory_id);`
- Filtros persistidos na URL (`?category=…&subcategory=…`) para compartilhamento e *back/forward*.

---

## 3. Novo chamado — seleção correta de subcategoria

Arquivo: `src/routes/tickets/new.tsx`.

- Verificar/garantir:
  - `Select` de subcategoria observa o `category_id` do form e refaz a query.
  - Quando categoria muda, `subcategory_id` é resetado.
  - Validação `zod`: `subcategory_id` obrigatório quando a categoria possui subcategorias ativas.
  - `payload` enviado em `insert` inclui `subcategory_id` (auditar para confirmar que está presente).
- Pré-selecionar a subcategoria “Treinamento Inicial de Informática” somente se o usuário escolher categoria “Treinamento de Usuário” via parâmetro de URL (não força default).

---

## 4. Administração de subcategorias (CRUD)

Nova rota: `src/routes/configuracoes.subcategorias.tsx` (e item no menu “Configurações”).

- Lista por categoria (combo no topo).
- Ações por linha: **Editar nome**, **Ativar/Desativar** (`active` boolean já existe), e definição opcional de `priority_default`, `sla_default_hours`, `group_default`.
- Botão **Nova subcategoria** abre `Dialog` com `name` + categoria selecionada.
- Validação client-side: nome ≥ 3 chars, *trim*, sem duplicar (checagem contra lista carregada + erro do banco em fallback).
- Permissões: tela protegida por `is_admin`; RLS já cobre (`subcat admin manage`).
- Não excluir registros para preservar histórico — apenas `active=false`. Listagem em Novo chamado/Filtros passa a filtrar `active=true`.

---

## Detalhes técnicos

- **Migração 1** (schema): índices únicos *ci*, índices de performance em `tickets`, função `normalize_category_name`, triggers, dedupe de existentes.
- **Migração 2 não necessária** se a 1 cobre tudo; manter uma única migração coesa.
- **Tipagem**: regenerar `src/integrations/supabase/types.ts` após a migração (automático).
- **Performance**: filtros usam índices novos; sem `ilike` em larga escala.
- **Compatibilidade**: nada quebra rotas existentes; só adiciona filtros e tela admin.

---

## Arquivos previstos

- `supabase/migrations/<timestamp>_categories_normalization_and_indexes.sql` (novo)
- `src/routes/configuracoes.subcategorias.tsx` (novo)
- `src/routes/tickets/index.tsx` (editar — filtros)
- `src/routes/tickets/new.tsx` (auditar/ajustar subcategoria)
- `src/components/layout/AppSidebar.tsx` (link para nova tela admin)
- Possíveis ajustes em `src/routes/configuracoes.alertas-sistema.tsx`-style padrões reutilizados na nova tela.

Posso seguir com a implementação?