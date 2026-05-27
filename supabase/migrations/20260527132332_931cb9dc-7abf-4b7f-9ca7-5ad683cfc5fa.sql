INSERT INTO public.help_tooltips (element_key, title, description, how_to_use) VALUES 
('menu-dashboard', 'Dashboard Principal', 'Visão geral do sistema com estatísticas e gráficos em tempo real.', 'Clique aqui para voltar à tela inicial e ver um resumo dos seus atendimentos.'),
('menu-chamados', 'Lista de Chamados', 'Acesse todos os seus pedidos de suporte abertos e finalizados.', 'Use esta área para acompanhar o progresso dos seus chamados e responder aos técnicos.'),
('menu-ativos', 'Gestão de Ativos', 'Visualize os equipamentos de TI vinculados a você (computador, monitor, etc).', 'Consulte as informações técnicas do seu hardware quando precisar abrir um chamado específico.'),
('menu-conhecimento', 'Base de Conhecimento', 'Manual de soluções rápidas para problemas comuns.', 'Pesquise aqui antes de abrir um chamado; a solução para o seu problema pode já estar documentada.')
ON CONFLICT (element_key) DO UPDATE SET 
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  how_to_use = EXCLUDED.how_to_use;
