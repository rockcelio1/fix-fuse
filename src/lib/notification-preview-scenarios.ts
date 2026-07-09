/**
 * Cenários de pré-visualização de templates.
 *
 * Cada cenário descreve um conjunto de valores de exemplo coerentes com
 * um determinado tipo de evento e status do chamado, para que o admin
 * possa validar rapidamente como o template aparece em situações reais.
 */
export interface PreviewScenario {
  id: string;
  label: string;
  description: string;
  /** Filtra cenários por event_key — vazio = serve para qualquer template. */
  eventKeys?: string[];
  ticketStatus: string;
  values: Record<string, string>;
}

const ORIGIN = typeof window !== "undefined" ? window.location.origin : "https://chamado.facom.com.br";
const T = "20451"; // ticket_id/ticket_number usado nos cenários
const ticketUrl = `${ORIGIN}/tickets/${T}`;
const evalUrl = `${ORIGIN}/tickets/${T}/avaliar`;

const baseUser = {
  user_name: "João da Silva",
  user_email: "joao@facom.com.br",
  user_department: "Administrativo",
  user_location: "Sala 12 / Bloco A",
  system_name: "Chamados FACOM",
  support_email: "suporte@facom.com.br",
  current_date: new Date().toLocaleDateString("pt-BR"),
  ticket_id: T,
};

export const PREVIEW_SCENARIOS: PreviewScenario[] = [
  {
    id: "ticket_opened_open",
    label: "Chamado aberto · Em aberto",
    description: "Solicitante acaba de abrir o chamado.",
    eventKeys: ["ticket_created", "ticket_opened", "ticket_new"],
    ticketStatus: "Aberto",
    values: {
      ...baseUser,
      ticket_number: "20451",
      ticket_title: "Computador não liga",
      title: "Computador não liga",
      ticket_status: "Aberto",
      ticket_priority: "Média",
      ticket_urgency: "Baixa",
      ticket_category: "Hardware",
      ticket_subcategory: "Estação de trabalho",
      ticket_description: "Ao pressionar o botão de energia, nada acontece.",
      ticket_created_at: new Date().toLocaleString("pt-BR"),
      ticket_url: "https://chamado.facom.com.br/tickets/20451",
      sla_due_at: "21/06/2026 09:00",
      sla_status: "Dentro do prazo",
    },
  },
  {
    id: "ticket_assigned_inprogress",
    label: "Chamado atribuído · Em andamento",
    description: "Técnico foi atribuído ao chamado.",
    eventKeys: ["ticket_assigned", "ticket_in_progress"],
    ticketStatus: "Em andamento",
    values: {
      ...baseUser,
      ticket_number: "20451",
      ticket_title: "Computador não liga",
      title: "Computador não liga",
      ticket_status: "Em andamento",
      ticket_priority: "Média",
      ticket_urgency: "Média",
      technician_name: "Maria Técnica",
      tech_name: "Maria Técnica",
      technician_email: "maria@facom.com.br",
      ticket_url: "https://chamado.facom.com.br/tickets/20451",
      sla_due_at: "21/06/2026 09:00",
      sla_status: "Dentro do prazo",
    },
  },
  {
    id: "ticket_comment_inprogress",
    label: "Comentário adicionado · Em andamento",
    description: "Novo comentário/atualização no chamado.",
    eventKeys: ["ticket_commented", "ticket_comment_added", "comment_added"],
    ticketStatus: "Em andamento",
    values: {
      ...baseUser,
      ticket_number: "20451",
      ticket_title: "Computador não liga",
      ticket_status: "Em andamento",
      author: "Maria Técnica",
      comment_text: "Identifiquei problema na fonte. Aguardando peça de reposição.",
      ticket_url: "https://chamado.facom.com.br/tickets/20451",
    },
  },
  {
    id: "ticket_sla_breached",
    label: "SLA estourado · Atrasado",
    description: "Chamado ultrapassou o prazo de SLA.",
    eventKeys: ["sla_breached", "sla_warning", "ticket_overdue"],
    ticketStatus: "Atrasado",
    values: {
      ...baseUser,
      ticket_number: "20451",
      ticket_title: "Computador não liga",
      ticket_status: "Atrasado",
      ticket_priority: "Alta",
      ticket_urgency: "Alta",
      sla_due_at: "18/06/2026 09:00",
      sla_status: "Estourado há 1 dia",
      ticket_url: "https://chamado.facom.com.br/tickets/20451",
    },
  },
  {
    id: "ticket_resolved_resolved",
    label: "Chamado resolvido · Resolvido",
    description: "Técnico marcou o chamado como resolvido.",
    eventKeys: ["ticket_resolved", "ticket_solved"],
    ticketStatus: "Resolvido",
    values: {
      ...baseUser,
      ticket_number: "20451",
      ticket_title: "Computador não liga",
      ticket_status: "Resolvido",
      technician_name: "Maria Técnica",
      tech_name: "Maria Técnica",
      resolution_text: "Fonte substituída. Computador testado e ligando normalmente.",
      duration: "1d 4h",
      ticket_url: "https://chamado.facom.com.br/tickets/20451",
      evaluation_url: "https://chamado.facom.com.br/tickets/20451/avaliar",
    },
  },
  {
    id: "ticket_closed_closed",
    label: "Chamado fechado · Fechado",
    description: "Chamado encerrado após confirmação do solicitante.",
    eventKeys: ["ticket_closed", "ticket_finished"],
    ticketStatus: "Fechado",
    values: {
      ...baseUser,
      ticket_number: "20451",
      ticket_title: "Computador não liga",
      ticket_status: "Fechado",
      closure_reason: "Resolvido pelo técnico — confirmado pelo solicitante",
      ticket_closed_at: new Date().toLocaleString("pt-BR"),
      duration: "1d 6h",
      ticket_url: "https://chamado.facom.com.br/tickets/20451",
      evaluation_url: "https://chamado.facom.com.br/tickets/20451/avaliar",
    },
  },
  {
    id: "ticket_cancelled",
    label: "Chamado cancelado · Cancelado",
    description: "Administrador cancelou o chamado.",
    eventKeys: ["ticket_cancelled", "ticket_canceled"],
    ticketStatus: "Cancelado",
    values: {
      ...baseUser,
      ticket_number: "20451",
      ticket_title: "Computador não liga",
      ticket_status: "Cancelado",
      closure_reason: "Chamado duplicado — ver #20440",
      ticket_url: "https://chamado.facom.com.br/tickets/20451",
    },
  },
  {
    id: "ticket_evaluated",
    label: "Avaliação recebida · Fechado",
    description: "Solicitante avaliou o atendimento.",
    eventKeys: ["ticket_evaluated", "ticket_rated", "evaluation_received"],
    ticketStatus: "Fechado",
    values: {
      ...baseUser,
      ticket_number: "20451",
      ticket_title: "Computador não liga",
      ticket_status: "Fechado",
      technician_name: "Maria Técnica",
      rating: "5",
      comment_text: "Atendimento excelente, muito rápido.",
    },
  },
];

/** Retorna os cenários mais relevantes para o template informado, com fallback para todos. */
export function scenariosForEvent(eventKey: string | undefined): PreviewScenario[] {
  if (!eventKey) return PREVIEW_SCENARIOS;
  const matches = PREVIEW_SCENARIOS.filter((s) => !s.eventKeys || s.eventKeys.some((k) => eventKey.includes(k) || k.includes(eventKey)));
  return matches.length ? matches : PREVIEW_SCENARIOS;
}
