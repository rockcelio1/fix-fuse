// Registry of pre-built ticket templates.
// Each template fills title, category, subcategory and the problem description
// of the new-ticket form. Extend this list to add new templates.

export type TicketTemplate = {
  id: string;
  title: string;
  categoryId: string;
  subcategoryId: string;
  categoryName: string;
  subcategoryName: string;
  description: string;
  keywords?: string[];
};

export const TRAINING_REQUEST_DESCRIPTION = `Solicito a abertura de chamado para realização de treinamento introdutório de TI para orientar o usuário sobre o uso correto, seguro e responsável dos recursos tecnológicos da FACOM e FACOM Vale.

O treinamento deverá abordar os seguintes pontos:

Acesso à rede corporativa da FACOM e FACOM Vale, explicando a forma correta de login, autenticação e utilização dos recursos disponíveis. Orientar também sobre o acesso aos servidores de arquivos, compartilhamentos de rede, pastas departamentais e permissões de acesso, demonstrando onde os documentos devem ser salvos e quais locais não devem ser utilizados para armazenamento de dados corporativos.

Deverá ser explicado o procedimento correto para salvar arquivos no servidor, evitando o uso da área de trabalho, pasta downloads ou armazenamento local do computador para documentos importantes da empresa. O usuário deve ser orientado que os arquivos corporativos devem permanecer nos locais definidos pela TI, garantindo segurança, backup e disponibilidade das informações.

Incluir orientações sobre impressão, seleção correta de impressoras, uso consciente de papel e toner, impressão colorida quando autorizada, tratamento de filas travadas e como solicitar suporte em caso de erro.

Também deverá ser abordado o acesso à internet, incluindo boas práticas de navegação, sites permitidos e não permitidos, riscos de acessar páginas desconhecidas, downloads não autorizados, uso de e-mail, links suspeitos, anexos, golpes, vírus e demais ameaças digitais.

O treinamento deve incluir o uso do sistema de chamados, explicando como abrir uma solicitação corretamente, informar o problema com clareza, anexar prints quando necessário, acompanhar o andamento do chamado e aguardar o atendimento da equipe de TI.

Deverão ser reforçadas as políticas de segurança, incluindo:

- Não compartilhar senha com outros usuários;
- Não utilizar login de terceiros;
- Bloquear o computador ao se ausentar;
- Não instalar programas sem autorização da TI;
- Não conectar pendrives ou dispositivos externos sem orientação;
- Não acessar pastas, arquivos ou sistemas sem autorização;
- Não excluir, mover ou alterar arquivos de pastas compartilhadas sem certeza da finalidade;
- Comunicar imediatamente a TI em caso de exclusão acidental de arquivo ou pasta;
- Informar imediatamente qualquer comportamento estranho no computador, suspeita de vírus, e-mail suspeito ou falha de acesso.

Também deverá ser orientado o que o usuário pode e não pode acessar dentro da rede da FACOM, respeitando os limites de permissão, confidencialidade das informações, setores da empresa e regras internas de segurança da informação.

O objetivo do treinamento é garantir que o usuário compreenda como utilizar os recursos de TI da empresa de forma correta, segura e padronizada, reduzindo riscos de perda de dados, falhas operacionais, acessos indevidos e problemas de segurança na rede corporativa.`;

export const TICKET_TEMPLATES: TicketTemplate[] = [
  {
    id: "treinamento-introdutorio",
    title:
      "Solicitação de Treinamento Introdutório – Acesso e Uso dos Recursos de TI FACOM",
    categoryId: "b326fbc2-efde-456e-b314-b05a20fdb4cd",
    subcategoryId: "8ff043cc-1f88-4807-88af-aeda0429585f",
    categoryName: "Treinamento de Usuário",
    subcategoryName: "Treinamento Inicial de Informática",
    description: TRAINING_REQUEST_DESCRIPTION,
    keywords: [
      "treinamento",
      "introdutorio",
      "introdutório",
      "capacitacao",
      "capacitação",
      "onboarding",
      "novo usuario",
      "novo usuário",
      "ti",
      "informatica",
      "informática",
    ],
  },
];

/** Remove accents and lowercase for fuzzy matching. */
export function normalizeSearch(value: string): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Score templates against a free-text query.
 * Higher score = better match. Templates with score 0 are filtered out
 * only when the user has typed something; otherwise all are returned.
 */
export function searchTemplates(query: string): TicketTemplate[] {
  const q = normalizeSearch(query);
  if (!q) return TICKET_TEMPLATES;

  const tokens = q.split(/\s+/).filter(Boolean);

  const scored = TICKET_TEMPLATES.map((tpl) => {
    const haystack = normalizeSearch(
      [tpl.title, tpl.categoryName, tpl.subcategoryName, ...(tpl.keywords || [])].join(" "),
    );
    let score = 0;
    for (const token of tokens) {
      if (haystack.includes(token)) score += token.length;
    }
    // Bonus when title starts with the query.
    if (normalizeSearch(tpl.title).startsWith(q)) score += 50;
    return { tpl, score };
  });

  const matched = scored.filter((s) => s.score > 0);
  if (matched.length === 0) return [];
  return matched.sort((a, b) => b.score - a.score).map((s) => s.tpl);
}
