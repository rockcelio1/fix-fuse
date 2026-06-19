import React, { useEffect, useState, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Bot, Send, Sparkles, ExternalLink } from "lucide-react";
import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

export type GuideTopic =
  | "start"
  | "opening"
  | "tracking"
  | "ia"
  | "kb"
  | "manual";

interface TopicConfig {
  title: string;
  systemPrompt: string;
  initialPrompt: string;
  quickLinks: { label: string; to: string }[];
}

const TOPICS: Record<GuideTopic, TopicConfig> = {
  start: {
    title: "Comece por aqui",
    systemPrompt:
      "Você é o tutor oficial do sistema de chamados FACOM. Explique de forma muito clara, didática e detalhada, em português do Brasil, como o usuário deve começar a usar o sistema. Liste em tópicos numerados (markdown) as funcionalidades básicas: 1) Dashboard, 2) Abrir chamado em /tickets/new, 3) Acompanhar chamados em /tickets, 4) Conversar com IA no chamado, 5) Base de conhecimento em /knowledge, 6) Notificações no sino do topo, 7) Configurações em /settings. Para cada item, explique o passo a passo com riqueza de detalhes. Use emojis discretos e markdown.",
    initialPrompt:
      "Faça um guia completo de boas-vindas explicando passo a passo todas as funcionalidades básicas do sistema FACOM.",
    quickLinks: [
      { label: "Ir ao Dashboard", to: "/" },
      { label: "Base de Conhecimento", to: "/knowledge" },
    ],
  },
  opening: {
    title: "Como abrir um chamado",
    systemPrompt:
      "Você é o tutor FACOM. Explique de forma extremamente detalhada e passo a passo, em português do Brasil e em markdown numerado, como abrir um novo chamado em /tickets/new: 1) Clicar em Novo Chamado, 2) Escolher categoria, 3) Definir urgência (com explicação dos níveis), 4) Descrever o problema com clareza, 5) Anexar imagens/arquivos se aplicável, 6) Usar o Consultor de IA para refinar a descrição, 7) Revisar e enviar, 8) Acompanhar o status. Dê dicas profissionais para que o chamado seja resolvido mais rápido.",
    initialPrompt: "Me ensine, passo a passo, como abrir um chamado corretamente.",
    quickLinks: [
      { label: "Abrir Chamado Agora", to: "/tickets/new" },
      { label: "Meus Chamados", to: "/tickets" },
    ],
  },
  tracking: {
    title: "Como acompanhar meus chamados",
    systemPrompt:
      "Você é o tutor FACOM. Explique detalhadamente como acompanhar chamados em /tickets: filtros, status (aberto, em andamento, aguardando, resolvido, fechado), abrir um chamado para ver detalhes, conversar com técnico, anexar arquivos, avaliar atendimento ao final. Markdown numerado.",
    initialPrompt: "Explique como acompanhar e interagir com meus chamados.",
    quickLinks: [{ label: "Ver Meus Chamados", to: "/tickets" }],
  },
  ia: {
    title: "Como usar o atendimento com IA",
    systemPrompt:
      "Você é o tutor FACOM. Explique detalhadamente como usar o Consultor de IA dentro de um chamado: enviar texto, colar/enviar imagens (screenshot), pedir diagnóstico, pedir sugestão de solução, e quando a IA aprova abertura do chamado oficialmente. Markdown numerado.",
    initialPrompt: "Como uso a IA para me ajudar a resolver problemas?",
    quickLinks: [{ label: "Abrir Chamado com IA", to: "/tickets/new" }],
  },
  kb: {
    title: "Como consultar a base de conhecimento",
    systemPrompt:
      "Você é o tutor FACOM. Explique como pesquisar e consumir artigos na Base de Conhecimento em /knowledge: busca, filtros por categoria, leitura do artigo, marcação como útil, sugerir novo artigo. Markdown numerado.",
    initialPrompt: "Como pesquiso e uso a base de conhecimento?",
    quickLinks: [{ label: "Abrir Base de Conhecimento", to: "/knowledge" }],
  },
  manual: {
    title: "Manual Completo do Sistema",
    systemPrompt:
      "Você é o redator técnico oficial do sistema FACOM. Gere um MANUAL COMPLETO em português do Brasil, com riqueza de detalhes, em markdown bem estruturado com títulos (##), subtítulos (###), listas numeradas, dicas (> blockquote) e seções. Cubra TODAS as áreas: 1) Visão Geral, 2) Login e Perfis, 3) Dashboard, 4) Abertura de Chamados (passo a passo detalhado), 5) Acompanhamento de Chamados, 6) Consultor de IA, 7) Base de Conhecimento, 8) Notificações, 9) Configurações Pessoais, 10) Boas Práticas, 11) FAQ, 12) Suporte Técnico (Celio (27) 99922-0732). Para cada seção, descreva a tela, os botões principais e o passo a passo. Use linguagem clara para usuários não técnicos.",
    initialPrompt:
      "Gere o manual completo do sistema FACOM com riqueza de detalhes, passo a passo.",
    quickLinks: [
      { label: "Ir para o Dashboard", to: "/" },
      { label: "Base de Conhecimento", to: "/knowledge" },
    ],
  },
};

interface Msg {
  role: "user" | "assistant";
  content: string;
}

export function HelpAIGuide({
  topic,
  open,
  onOpenChange,
}: {
  topic: GuideTopic | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const navigate = useNavigate();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const startedRef = useRef<string | null>(null);

  const config = topic ? TOPICS[topic] : null;

  useEffect(() => {
    if (!open || !topic || !config) return;
    if (startedRef.current === topic) return;
    startedRef.current = topic;
    setMessages([]);
    void send(config.initialPrompt, config.systemPrompt, []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, topic]);

  useEffect(() => {
    if (!open) startedRef.current = null;
  }, [open]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  async function send(text: string, systemPrompt: string, history: Msg[]) {
    if (!text.trim() || loading) return;
    const userMsg: Msg = { role: "user", content: text };
    const next = [...history, userMsg];
    setMessages(next);
    setInput("");
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("chat-with-ai", {
        body: {
          message: text,
          history: next.slice(-10),
          systemPrompt,
        },
      });
      if (error) throw error;
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data?.reply ?? "Sem resposta." },
      ]);
    } catch (e: any) {
      console.error(e);
      toast.error("Erro ao consultar IA. Tente novamente.");
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            "Não consegui responder agora. Verifique sua conexão e tente novamente.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl p-0 overflow-hidden border-none shadow-2xl">
        <DialogHeader className="bg-primary text-primary-foreground p-4">
          <DialogTitle className="flex items-center gap-2 text-base font-black uppercase tracking-tight">
            <Sparkles className="h-5 w-5" />
            {config?.title ?? "Assistente"}
          </DialogTitle>
          <DialogDescription className="text-primary-foreground/80 text-xs">
            Guiado por Inteligência Artificial • Sistema FACOM
          </DialogDescription>
        </DialogHeader>

        {config && config.quickLinks.length > 0 && (
          <div className="flex flex-wrap gap-2 px-4 pt-3">
            {config.quickLinks.map((l) => (
              <Button
                key={l.to}
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                onClick={() => {
                  navigate({ to: l.to });
                  onOpenChange(false);
                }}
              >
                <ExternalLink className="h-3 w-3 mr-1" />
                {l.label}
              </Button>
            ))}
          </div>
        )}

        <ScrollArea className="h-[60vh] px-4 py-3" ref={scrollRef as any}>
          <div className="space-y-4">
            {messages.map((m, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className={
                  m.role === "user"
                    ? "flex justify-end"
                    : "flex items-start gap-2"
                }
              >
                {m.role === "assistant" && (
                  <div className="h-7 w-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                    <Bot className="h-4 w-4" />
                  </div>
                )}
                <div
                  className={
                    m.role === "user"
                      ? "bg-primary text-primary-foreground rounded-2xl rounded-tr-sm px-4 py-2 max-w-[85%] text-sm"
                      : "prose prose-sm dark:prose-invert max-w-[85%] bg-muted rounded-2xl rounded-tl-sm px-4 py-3"
                  }
                >
                  {m.role === "assistant" ? (
                    <ReactMarkdown>{m.content}</ReactMarkdown>
                  ) : (
                    <span>{m.content}</span>
                  )}
                </div>
              </motion.div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <div className="h-2 w-2 bg-primary rounded-full animate-bounce" />
                <div
                  className="h-2 w-2 bg-primary rounded-full animate-bounce"
                  style={{ animationDelay: "0.15s" }}
                />
                <div
                  className="h-2 w-2 bg-primary rounded-full animate-bounce"
                  style={{ animationDelay: "0.3s" }}
                />
                <span>IA está escrevendo...</span>
              </div>
            )}
          </div>
        </ScrollArea>

        <div className="border-t p-3 flex gap-2 bg-muted/30">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && config) {
                e.preventDefault();
                send(input, config.systemPrompt, messages);
              }
            }}
            placeholder="Pergunte algo sobre o sistema..."
            disabled={loading}
            className="flex-1"
          />
          <Button
            disabled={loading || !input.trim() || !config}
            onClick={() => config && send(input, config.systemPrompt, messages)}
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
