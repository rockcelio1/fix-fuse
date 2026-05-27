INSERT INTO public.help_tooltips (element_key, title, description, how_to_use) VALUES 
('new-ticket-btn', 'Novo Chamado', 'Use este botão para pedir ajuda à TI.', 'Clique aqui quando tiver problema com computador, internet, sistema, impressora ou acesso.'),
('monitor-btn', 'Monitorar Atendimentos', 'Veja o andamento de todos os seus chamados.', 'Clique para ver detalhes, responder técnicos ou verificar se seu problema já foi resolvido.')
ON CONFLICT (element_key) DO UPDATE SET 
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  how_to_use = EXCLUDED.how_to_use;
