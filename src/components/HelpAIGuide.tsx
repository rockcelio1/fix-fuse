import React, { useEffect, useState, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Bot,
  Send,
  Sparkles,
  ExternalLink,
  X,
  Maximize2,
  Minimize2,
  Star,
  GripVertical,
  RefreshCw,
} from "lucide-react";
import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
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
      "Você é o tutor oficial do sistema de chamados FACOM. Gere uma documentação no padrão ABNT (títulos hierárquicos, parágrafos justificados, linguagem formal), em português do Brasil e em markdown. Estruture com '## 1. Introdução', '## 2. Dashboard', '## 3. Abertura de Chamado', '## 4. Acompanhamento', '## 5. IA no Atendimento', '## 6. Base de Conhecimento', '## 7. Notificações', '## 8. Configurações', '## 9. Considerações Finais'. Para cada seção, descreva o passo a passo com riqueza de detalhes.",
    initialPrompt:
      "Gere a documentação completa de boas-vindas no padrão ABNT explicando todas as funcionalidades básicas do sistema FACOM.",
    quickLinks: [
      { label: "Ir ao Dashboard", to: "/" },
      { label: "Base de Conhecimento", to: "/knowledge" },
    ],
  },
  opening: {
    title: "Como abrir um chamado",
    systemPrompt:
      "Você é o tutor FACOM. Gere documentação em padrão ABNT (markdown) sobre abertura de chamado em /tickets/new. Seções: '## 1. Introdução', '## 2. Acesso à Tela', '## 3. Categoria e Subcategoria', '## 4. Urgência', '## 5. Descrição do Problema', '## 6. Anexos', '## 7. Consultor de IA', '## 8. Revisão e Envio', '## 9. Acompanhamento', '## 10. Boas Práticas'. Descreva detalhadamente cada passo.",
    initialPrompt: "Gere a documentação ABNT sobre como abrir um chamado corretamente.",
    quickLinks: [
      { label: "Abrir Chamado Agora", to: "/tickets/new" },
      { label: "Meus Chamados", to: "/tickets" },
    ],
  },
  tracking: {
    title: "Como acompanhar meus chamados",
    systemPrompt:
      "Você é o tutor FACOM. Gere documentação ABNT em markdown sobre acompanhamento de chamados em /tickets. Seções numeradas (## 1, ## 2, ...): Introdução, Listagem, Filtros, Status, Detalhes do Chamado, Conversa com Técnico, Anexos, Avaliação Final.",
    initialPrompt: "Gere documentação ABNT sobre acompanhamento de chamados.",
    quickLinks: [{ label: "Ver Meus Chamados", to: "/tickets" }],
  },
  ia: {
    title: "Como usar o atendimento com IA",
    systemPrompt:
      "Você é o tutor FACOM. Gere documentação ABNT em markdown sobre o Consultor de IA dentro do chamado. Seções numeradas (## 1, ## 2, ...): Introdução, Iniciando a Conversa, Envio de Imagens, Diagnóstico, Sugestão de Solução, Aprovação para Abertura Oficial, Limitações.",
    initialPrompt: "Gere documentação ABNT sobre o uso da IA no atendimento.",
    quickLinks: [{ label: "Abrir Chamado com IA", to: "/tickets/new" }],
  },
  kb: {
    title: "Como consultar a base de conhecimento",
    systemPrompt:
      "Você é o tutor FACOM. Gere documentação ABNT em markdown sobre a Base de Conhecimento em /knowledge. Seções numeradas (## 1, ## 2, ...): Introdução, Busca, Filtros por Categoria, Leitura do Artigo, Avaliação, Sugestão de Novo Artigo.",
    initialPrompt: "Gere documentação ABNT sobre a base de conhecimento.",
    quickLinks: [{ label: "Abrir Base de Conhecimento", to: "/knowledge" }],
  },
  manual: {
    title: "Manual Completo do Sistema",
    systemPrompt:
      "Você é o redator técnico oficial FACOM. Gere o MANUAL COMPLETO no padrão ABNT em português do Brasil, markdown bem estruturado com '## 1. Visão Geral', '## 2. Login e Perfis', '## 3. Dashboard', '## 4. Abertura de Chamados', '## 5. Acompanhamento', '## 6. Consultor de IA', '## 7. Base de Conhecimento', '## 8. Notificações', '## 9. Configurações Pessoais', '## 10. Boas Práticas', '## 11. FAQ', '## 12. Suporte Técnico'. Para cada seção descreva tela, botões e passo a passo. Suporte: Celio (27) 99922-0732.",
    initialPrompt:
      "Gere o manual completo do sistema FACOM em padrão ABNT, com riqueza de detalhes.",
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

function extractSteps(markdown: string): string[] {
  // Use H2 headings (## ...) as steps
  const lines = markdown.split("\n");
  const steps: string[] = [];
  for (const l of lines) {
    const m = l.match(/^##\s+(.+?)\s*$/);
    if (m) steps.push(m[1].trim());
  }
  return steps;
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
  const [loadingGuide, setLoadingGuide] = useState(false);
  const [guideContent, setGuideContent] = useState<string>("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [completedSteps, setCompletedSteps] = useState<Set<string>>(new Set());
  const [feedbackRating, setFeedbackRating] = useState(0);
  const [feedbackComment, setFeedbackComment] = useState("");
  const [feedbackSent, setFeedbackSent] = useState(false);

  // Window state
  const [fullscreen, setFullscreen] = useState(false);
  const [pos, setPos] = useState({ x: 80, y: 60 });
  const [size, setSize] = useState({ w: 880, h: 640 });
  const dragRef = useRef<{ dragging: boolean; offX: number; offY: number }>({
    dragging: false,
    offX: 0,
    offY: 0,
  });
  const resizeRef = useRef<{ resizing: boolean; startX: number; startY: number; startW: number; startH: number }>({
    resizing: false,
    startX: 0,
    startY: 0,
    startW: 0,
    startH: 0,
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const config = topic ? TOPICS[topic] : null;

  const progressKey = topic ? `help-guide-progress-${topic}` : "";

  // Check admin role
  useEffect(() => {
    if (!open) return;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .eq("role", "administrador" as any)
        .maybeSingle();
      setIsAdmin(!!data);
    })();
  }, [open]);

  // Load progress from localStorage
  useEffect(() => {
    if (!open || !progressKey) return;
    try {
      const saved = localStorage.getItem(progressKey);
      if (saved) setCompletedSteps(new Set(JSON.parse(saved)));
      else setCompletedSteps(new Set());
    } catch {
      setCompletedSteps(new Set());
    }
  }, [open, progressKey]);

  // Load or generate guide content
  const loadGuide = useCallback(
    async (forceRegenerate = false) => {
      if (!topic || !config) return;
      setLoadingGuide(true);
      setMessages([]);
      try {
        if (!forceRegenerate) {
          const { data: existing } = await supabase
            .from("help_ai_guides")
            .select("content")
            .eq("topic", topic)
            .maybeSingle();
          if (existing?.content) {
            setGuideContent(existing.content);
            setLoadingGuide(false);
            return;
          }
        }
        // Generate via AI
        const { data, error } = await supabase.functions.invoke("chat-with-ai", {
          body: {
            message: config.initialPrompt,
            history: [],
            systemPrompt: config.systemPrompt,
          },
        });
        if (error) throw error;
        const content = data?.reply ?? "";
        setGuideContent(content);
        // Save shared (insert or update)
        const { data: { user } } = await supabase.auth.getUser();
        await supabase.from("help_ai_guides").upsert(
          {
            topic,
            title: config.title,
            content,
            generated_by: user?.id ?? null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "topic" }
        );
      } catch (e) {
        console.error(e);
        toast.error("Erro ao carregar documentação.");
      } finally {
        setLoadingGuide(false);
      }
    },
    [topic, config]
  );

  useEffect(() => {
    if (open && topic) {
      setFeedbackSent(false);
      setFeedbackRating(0);
      setFeedbackComment("");
      void loadGuide(false);
      setTimeout(() => inputRef.current?.focus(), 200);
    }
  }, [open, topic, loadGuide]);

  // Esc closes
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  // Drag handlers
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (dragRef.current.dragging && !fullscreen) {
        const x = e.clientX - dragRef.current.offX;
        const y = e.clientY - dragRef.current.offY;
        setPos({
          x: Math.max(0, Math.min(x, window.innerWidth - 200)),
          y: Math.max(0, Math.min(y, window.innerHeight - 80)),
        });
      }
      if (resizeRef.current.resizing && !fullscreen) {
        const dx = e.clientX - resizeRef.current.startX;
        const dy = e.clientY - resizeRef.current.startY;
        setSize({
          w: Math.max(420, resizeRef.current.startW + dx),
          h: Math.max(360, resizeRef.current.startH + dy),
        });
      }
    };
    const onUp = () => {
      dragRef.current.dragging = false;
      resizeRef.current.resizing = false;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [fullscreen]);

  const onHeaderDown = (e: React.MouseEvent) => {
    if (fullscreen) return;
    dragRef.current.dragging = true;
    dragRef.current.offX = e.clientX - pos.x;
    dragRef.current.offY = e.clientY - pos.y;
  };
  const onResizeDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    resizeRef.current.resizing = true;
    resizeRef.current.startX = e.clientX;
    resizeRef.current.startY = e.clientY;
    resizeRef.current.startW = size.w;
    resizeRef.current.startH = size.h;
  };

  async function send(text: string) {
    if (!text.trim() || loading || !config) return;
    const userMsg: Msg = { role: "user", content: text };
    const next = [...messages, userMsg];
    setMessages(next);
    setInput("");
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("chat-with-ai", {
        body: {
          message: text,
          history: next.slice(-10),
          systemPrompt:
            config.systemPrompt +
            "\n\nContexto da documentação atual:\n" +
            guideContent.slice(0, 4000),
        },
      });
      if (error) throw error;
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data?.reply ?? "Sem resposta." },
      ]);
    } catch (e) {
      console.error(e);
      toast.error("Erro ao consultar IA. Tente novamente.");
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }

  const toggleStep = (step: string) => {
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(step)) next.delete(step);
      else next.add(step);
      try {
        localStorage.setItem(progressKey, JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });
  };

  async function sendFeedback() {
    if (!feedbackRating || !topic) return;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Faça login para enviar feedback.");
        return;
      }
      const { error } = await supabase.from("help_guide_feedback").insert({
        topic,
        user_id: user.id,
        rating: feedbackRating,
        comment: feedbackComment || null,
      });
      if (error) throw error;
      setFeedbackSent(true);
      toast.success("Obrigado pelo feedback!");
    } catch (e) {
      console.error(e);
      toast.error("Não foi possível enviar feedback.");
    }
  }

  const steps = extractSteps(guideContent);
  const progressPct =
    steps.length > 0
      ? Math.round(
          (steps.filter((s) => completedSteps.has(s)).length / steps.length) * 100
        )
      : 0;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  if (!open || !config) return null;

  const dialogStyle: React.CSSProperties = fullscreen
    ? { inset: 0, width: "100vw", height: "100vh", borderRadius: 0 }
    : { left: pos.x, top: pos.y, width: size.w, height: size.h };

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-guide-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onOpenChange(false);
      }}
    >
      <motion.div
        ref={dialogRef}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="absolute bg-background text-foreground rounded-xl shadow-2xl border-2 border-primary/30 flex flex-col overflow-hidden"
        style={dialogStyle}
      >
        {/* Header (draggable) */}
        <div
          onMouseDown={onHeaderDown}
          className={`bg-primary text-primary-foreground px-4 py-3 flex items-center gap-2 ${
            fullscreen ? "" : "cursor-move"
          }`}
        >
          {!fullscreen && <GripVertical className="h-4 w-4 opacity-70" aria-hidden="true" />}
          <Sparkles className="h-5 w-5" aria-hidden="true" />
          <h2
            id="help-guide-title"
            className="flex-1 text-base font-black uppercase tracking-tight"
          >
            {config.title}
          </h2>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-primary-foreground hover:bg-white/15"
            onClick={() => loadGuide(true)}
            aria-label="Regenerar documentação"
            title="Regenerar (apenas administradores)"
            disabled={!isAdmin || loadingGuide}
          >
            <RefreshCw className={`h-4 w-4 ${loadingGuide ? "animate-spin" : ""}`} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-primary-foreground hover:bg-white/15"
            onClick={() => setFullscreen((v) => !v)}
            aria-label={fullscreen ? "Sair da tela cheia" : "Tela cheia"}
          >
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-primary-foreground hover:bg-white/15"
            onClick={() => onOpenChange(false)}
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Quick links */}
        {config.quickLinks.length > 0 && (
          <div className="flex flex-wrap gap-2 px-4 pt-3 border-b pb-3 bg-muted/30">
            {config.quickLinks.map((l) => (
              <Button
                key={l.to}
                size="sm"
                variant="outline"
                className="h-8 text-xs font-semibold"
                onClick={() => {
                  navigate({ to: l.to });
                  onOpenChange(false);
                }}
              >
                <ExternalLink className="h-3 w-3 mr-1" aria-hidden="true" />
                {l.label}
              </Button>
            ))}
          </div>
        )}

        {/* Progress */}
        {steps.length > 0 && (
          <div className="px-4 py-2 border-b bg-background">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-foreground">
                Progresso: {progressPct}% ({steps.filter((s) => completedSteps.has(s)).length}/{steps.length})
              </span>
            </div>
            <Progress value={progressPct} aria-label={`Progresso ${progressPct}%`} />
          </div>
        )}

        {/* Body */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-[220px_1fr] overflow-hidden">
          {/* Steps sidebar */}
          {steps.length > 0 && (
            <aside
              className="hidden md:block border-r bg-muted/20 overflow-y-auto p-2"
              aria-label="Etapas do guia"
            >
              <ul className="space-y-1">
                {steps.map((s, i) => {
                  const checked = completedSteps.has(s);
                  return (
                    <li key={i}>
                      <label className="flex items-start gap-2 p-2 rounded-md hover:bg-primary/5 cursor-pointer text-xs">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => toggleStep(s)}
                          aria-label={`Marcar etapa ${i + 1} como concluída`}
                        />
                        <span className={checked ? "line-through opacity-60" : "font-semibold"}>
                          {s}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </aside>
          )}

          {/* Main content */}
          <ScrollArea className="overflow-hidden" ref={scrollRef as any}>
            <div className="px-6 py-4">
              {loadingGuide ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground py-12 justify-center">
                  <div className="h-6 w-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  Carregando documentação...
                </div>
              ) : (
                <article
                  className="abnt-doc prose prose-base max-w-none dark:prose-invert"
                  style={{
                    fontFamily: '"Times New Roman", Times, Georgia, serif',
                    fontSize: "16px",
                    lineHeight: 1.6,
                    textAlign: "justify",
                    color: "hsl(var(--foreground))",
                    WebkitFontSmoothing: "antialiased",
                    MozOsxFontSmoothing: "grayscale",
                  }}
                >
                  <ReactMarkdown>{guideContent || "_Sem conteúdo._"}</ReactMarkdown>
                </article>
              )}

              {/* Chat extra */}
              {messages.length > 0 && (
                <section className="mt-6 border-t pt-4 space-y-4" aria-label="Perguntas e respostas">
                  <h3 className="text-sm font-black uppercase tracking-tight">
                    Perguntas
                  </h3>
                  {messages.map((m, i) => (
                    <div
                      key={i}
                      className={
                        m.role === "user" ? "flex justify-end" : "flex items-start gap-2"
                      }
                    >
                      {m.role === "assistant" && (
                        <div className="h-7 w-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                          <Bot className="h-4 w-4" aria-hidden="true" />
                        </div>
                      )}
                      <div
                        className={
                          m.role === "user"
                            ? "bg-primary text-primary-foreground rounded-2xl rounded-tr-sm px-4 py-2 max-w-[85%] text-sm font-medium"
                            : "max-w-[85%] bg-muted text-foreground rounded-2xl rounded-tl-sm px-4 py-3 text-sm"
                        }
                      >
                        {m.role === "assistant" ? (
                          <div
                            style={{
                              fontFamily: '"Times New Roman", Times, serif',
                              fontSize: "15px",
                              lineHeight: 1.55,
                            }}
                          >
                            <ReactMarkdown>{m.content}</ReactMarkdown>
                          </div>
                        ) : (
                          <span>{m.content}</span>
                        )}
                      </div>
                    </div>
                  ))}
                  {loading && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <div className="h-2 w-2 bg-primary rounded-full animate-bounce" />
                      <span>IA está escrevendo...</span>
                    </div>
                  )}
                </section>
              )}

              {/* Feedback */}
              {!loadingGuide && (
                <section
                  className="mt-8 border-t pt-4"
                  aria-label="Feedback sobre este guia"
                >
                  <h3 className="text-sm font-black uppercase tracking-tight mb-2">
                    Esta explicação foi útil?
                  </h3>
                  {feedbackSent ? (
                    <p className="text-sm text-green-600 font-bold">
                      ✓ Obrigado pelo feedback!
                    </p>
                  ) : (
                    <div className="space-y-2">
                      <div
                        className="flex items-center gap-1"
                        role="radiogroup"
                        aria-label="Avaliação de 1 a 5 estrelas"
                      >
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            role="radio"
                            aria-checked={feedbackRating === n}
                            aria-label={`${n} estrela${n > 1 ? "s" : ""}`}
                            onClick={() => setFeedbackRating(n)}
                            className="p-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                          >
                            <Star
                              className={`h-6 w-6 ${
                                n <= feedbackRating
                                  ? "fill-yellow-400 text-yellow-400"
                                  : "text-muted-foreground"
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                      <Textarea
                        value={feedbackComment}
                        onChange={(e) => setFeedbackComment(e.target.value)}
                        placeholder="O que poderíamos melhorar? (opcional)"
                        rows={2}
                        aria-label="Comentário de feedback"
                      />
                      <Button
                        size="sm"
                        onClick={sendFeedback}
                        disabled={!feedbackRating}
                      >
                        Enviar feedback
                      </Button>
                    </div>
                  )}
                </section>
              )}
            </div>
          </ScrollArea>
        </div>

        {/* Composer */}
        <div className="border-t p-3 flex gap-2 bg-muted/30">
          <label htmlFor="guide-question" className="sr-only">
            Pergunta sobre o guia
          </label>
          <Input
            id="guide-question"
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            placeholder="Tem dúvida? Pergunte sobre o conteúdo..."
            disabled={loading}
            className="flex-1"
          />
          <Button
            disabled={loading || !input.trim()}
            onClick={() => send(input)}
            aria-label="Enviar pergunta"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>

        {/* Resize handle */}
        {!fullscreen && (
          <div
            onMouseDown={onResizeDown}
            className="absolute bottom-0 right-0 w-4 h-4 cursor-se-resize"
            aria-label="Redimensionar"
            role="separator"
            style={{
              background:
                "linear-gradient(135deg, transparent 50%, hsl(var(--primary)) 50%)",
            }}
          />
        )}
      </motion.div>
    </div>
  );
}
