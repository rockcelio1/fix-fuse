import { useState, useEffect, useRef, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Bot, User, Send, Sparkles, X, CheckCircle2, Camera, Check, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { motion, AnimatePresence } from "framer-motion";
import { uploadProcessedImage } from "@/utils/imageProcessing";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";

interface Message {
  role: "user" | "assistant";
  content: string;
  image_url?: string;
}

interface TicketAIConsultantProps {
  onApproval?: (data: {
    title: string;
    description: string;
    clientRequestId: string;
    source: "ai_summary" | "ai_fallback";
    categoryId?: string;
    subcategoryId?: string;
    categoryName?: string;
    subcategoryName?: string;
  }) => void;
}

interface CategoryRow { id: string; name: string }
interface SubcategoryRow { id: string; name: string; category_id: string }

export function TicketAIConsultant({ onApproval }: TicketAIConsultantProps) {

  const [isOpen, setIsOpen] = useState(false);
  const getTimeGreeting = () => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return "Bom dia";
    if (hour >= 12 && hour < 18) return "Boa tarde";
    return "Boa noite";
  };

  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: `${getTimeGreeting()}! Sou o Assistente Virtual FACOM. Para agilizar seu atendimento, por favor, descreva o que está acontecendo. Analisarei se é necessária a abertura de um chamado ou se posso resolver agora!`
    }
  ]);

  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isApproved, setIsApproved] = useState(false);
  const [beepEnabled, setBeepEnabled] = useState(true);
  const [beepSound, setBeepSound] = useState("notification");
  const [lastInteraction, setLastInteraction] = useState(Date.now());
  const [isWarningSent, setIsWarningSent] = useState(false);
  const [summaryData, setSummaryData] = useState<{
    title: string;
    description: string;
    categoryId?: string;
    subcategoryId?: string;
    categoryName?: string;
    subcategoryName?: string;
  } | null>(null);
  const [showApprovalDialog, setShowApprovalDialog] = useState(false);
  const [categoriesList, setCategoriesList] = useState<CategoryRow[]>([]);
  const [subcategoriesList, setSubcategoriesList] = useState<SubcategoryRow[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Idempotência: um único client_request_id por sessão do consultor — qualquer caminho
  // (resumo aprovado ou fallback após falha da IA) gera apenas um chamado no backend.
  const clientRequestIdRef = useRef<string>(
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
  const approvalSentRef = useRef(false);
  const fireApproval = useCallback(
    (
      payload: {
        title: string;
        description: string;
        categoryId?: string;
        subcategoryId?: string;
        categoryName?: string;
        subcategoryName?: string;
      },
      source: "ai_summary" | "ai_fallback"
    ) => {
      if (approvalSentRef.current) return;
      approvalSentRef.current = true;
      onApproval?.({ ...payload, clientRequestId: clientRequestIdRef.current, source });
    },
    [onApproval]
  );

  const INACTIVITY_LIMIT = 5 * 60 * 1000;
  const WARNING_LIMIT = 4 * 60 * 1000;

  const playBeep = () => {
    if (beepEnabled) {
      const soundPath = beepSound.startsWith('/') ? beepSound : `/sounds/${beepSound}.mp3`;
      const audio = new Audio(soundPath);
      audio.play().catch(e => console.warn("Erro ao tocar beep:", e));
    }
  };

  useEffect(() => {
    if (messages.length > 1 && messages[messages.length - 1].role === "assistant") {
      playBeep();
    }
  }, [messages]);

  useEffect(() => {
    const loadAISettings = async () => {
      const { data } = await supabase.from("ai_settings").select("beep_enabled, beep_sound").maybeSingle();
      if (data) {
        setBeepEnabled(data.beep_enabled ?? true);
        setBeepSound(data.beep_sound ?? "notification");
      }
    };
    const loadCategories = async () => {
      const [{ data: cats }, { data: subs }] = await Promise.all([
        supabase.from("ticket_categories").select("id, name").order("name"),
        supabase.from("ticket_subcategories").select("id, name, category_id").order("name"),
      ]);
      if (cats) setCategoriesList(cats as CategoryRow[]);
      if (subs) setSubcategoriesList(subs as SubcategoryRow[]);
    };
    loadAISettings();
    loadCategories();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      const inactiveTime = Date.now() - lastInteraction;
      if (isOpen && !isApproved) {
        if (inactiveTime >= INACTIVITY_LIMIT) {
          setIsOpen(false);
          toast.error("Chat encerrado por inatividade.");
        } else if (inactiveTime >= WARNING_LIMIT && !isWarningSent) {
          setMessages(prev => [...prev, { 
            role: "assistant", 
            content: "⚠️ Você ainda está aí? Preciso de sua interação para dar andamento no processo de abertura de chamado!" 
          }]);
          setIsWarningSent(true);
        }
      }
    }, 10000);
    return () => clearInterval(timer);
  }, [lastInteraction, isOpen, isApproved, isWarningSent]);

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      const scrollElement = scrollRef.current.querySelector('[data-radix-scroll-area-viewport]');
      if (scrollElement) {
        scrollElement.scrollTo({
          top: scrollElement.scrollHeight,
          behavior: 'smooth'
        });
      }
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading, scrollToBottom]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(scrollToBottom, 100);
    }
  }, [isOpen, scrollToBottom]);

  const handleImageUpload = async (file: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error("Por favor, selecione uma imagem.");
      return;
    }
    setIsLoading(true);
    setLastInteraction(Date.now());
    setIsWarningSent(false);
    try {
      const publicUrl = await uploadProcessedImage(file);
      const newUserMessage: Message = { 
        role: "user", 
        content: "Enviei uma imagem para análise.",
        image_url: publicUrl 
      };
      const updatedMessages = [...messages, newUserMessage];
      setMessages(updatedMessages);
      const { data, error } = await supabase.functions.invoke("chat-with-ai", {
        body: { 
          message: "O usuário enviou uma imagem para análise.",
          image_url: publicUrl,
          history: updatedMessages.slice(-10),
          systemPrompt: `Você é o assistente técnico da FACOM. Analise a imagem enviada se necessário para o diagnóstico. Se precisar abrir chamado, inclua [APROVADO_PARA_CHAMADO].`
        }
      });
      if (error) throw error;
      setMessages(prev => [...prev, { role: "assistant", content: data.reply }]);
    } catch (error: any) {
      console.error("Erro no upload/análise:", error);
      toast.error("Erro ao processar imagem.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleImageUpload(file);
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const items = e.clipboardData.items;
    let foundImage = false;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf("image") !== -1) {
        const file = items[i].getAsFile();
        if (file) {
          handleImageUpload(file);
          foundImage = true;
          break;
        }
      }
    }
    if (foundImage) e.preventDefault();
  };

  const handleSendMessage = async () => {
    if (!input.trim() || isLoading || isApproved) return;
    const userMessage = input.trim();
    setInput("");
    setMessages(prev => [...prev, { role: "user", content: userMessage }]);
    playBeep();
    setIsLoading(true);
    setLastInteraction(Date.now());
    setIsWarningSent(false);
    try {
      // Monta o catálogo de categorias/subcategorias para a IA classificar
      const catalog = categoriesList
        .map((c) => {
          const subs = subcategoriesList
            .filter((s) => s.category_id === c.id)
            .map((s) => `- ${s.name}`)
            .join("\n");
          return `* ${c.name}\n${subs || "- (sem subcategorias)"}`;
        })
        .join("\n");

      const systemPrompt = `Você é o assistente técnico da FACOM. Objetivo: Fazer uma triagem.
1. Se o problema for simples, tente resolver.
2. Se o problema exigir um técnico, gere um resumo e inclua [SOLICITAR_APROVACAO] seguido EXATAMENTE no formato:
Título: <título curto>
Categoria: <nome exato da categoria escolhida>
Subcategoria: <nome exato da subcategoria que melhor se enquadra>
Descrição: <descrição detalhada>

Use OBRIGATORIAMENTE uma categoria e subcategoria do catálogo abaixo (copie o nome exatamente). Se nenhuma subcategoria parecer adequada, escolha a mais próxima — o usuário poderá ajustar.

CATÁLOGO:
${catalog}`;

      const { data, error } = await supabase.functions.invoke("chat-with-ai", {
        body: {
          message: userMessage,
          history: messages.slice(-10),
          systemPrompt,
        }
      });
      if (error) throw error;
      let reply = typeof data?.reply === "string" ? data.reply : "";
      if (!reply) throw new Error("Resposta vazia do assistente.");
      if (reply.includes("[SOLICITAR_APROVACAO]")) {
        const parts = reply.split("[SOLICITAR_APROVACAO]");
        const assistantText = parts[0].trim();
        const summary = parts[1].trim();
        setMessages(prev => [...prev, { role: "assistant", content: assistantText || "Entendido. Preparei um resumo do seu chamado para aprovação:" }]);

        const extract = (label: string) => {
          const m = summary.match(new RegExp(`^\\s*${label}\\s*:\\s*(.+)$`, "im"));
          return m?.[1]?.trim() || "";
        };
        const title = extract("T[íi]tulo") || extract("Assunto") || userMessage.slice(0, 50);
        const categoryName = extract("Categoria");
        const subcategoryName = extract("Subcategoria");
        const descriptionRaw = extract("Descri[çc][ãa]o");
        const description = descriptionRaw || summary
          .replace(/^\s*(T[íi]tulo|Assunto|Categoria|Subcategoria|Descri[çc][ãa]o)\s*:.*$/gim, "")
          .trim() || userMessage;

        // Mapeia nomes -> IDs (case-insensitive, com fallback por includes)
        const norm = (s: string) => s.toLowerCase().trim();
        const matchedCategory = categoriesList.find(
          (c) => norm(c.name) === norm(categoryName)
        ) || categoriesList.find((c) => categoryName && norm(c.name).includes(norm(categoryName)));
        const candidateSubs = matchedCategory
          ? subcategoriesList.filter((s) => s.category_id === matchedCategory.id)
          : subcategoriesList;
        const matchedSubcategory = candidateSubs.find(
          (s) => norm(s.name) === norm(subcategoryName)
        ) || candidateSubs.find((s) => subcategoryName && norm(s.name).includes(norm(subcategoryName)));

        setSummaryData({
          title,
          description,
          categoryId: matchedCategory?.id,
          subcategoryId: matchedSubcategory?.id,
          categoryName: matchedCategory?.name,
          subcategoryName: matchedSubcategory?.name,
        });
        setShowApprovalDialog(true);
      } else {
        setMessages(prev => [...prev, { role: "assistant", content: reply }]);
      }
    } catch (error: any) {
      console.error("AI Error:", error);
      toast.warning("A IA oscilou, mas a abertura do chamado foi liberada.");
      const fallbackDescription = userMessage.trim() || messages
        .filter((m) => m.role === "user")
        .map((m) => m.content)
        .join("\n");
      setMessages(prev => [...prev, { 
        role: "assistant", 
        content: "Desculpe, tive um problema técnico. Vou liberar a abertura do chamado para você." 
      }]);
      setIsApproved(true);
      setTimeout(() => {
        fireApproval(
          {
            title: fallbackDescription.slice(0, 70) || "Solicitação de suporte técnico",
            description: fallbackDescription || "Falha temporária na triagem por IA. Usuário solicitou abertura de chamado.",
          },
          "ai_fallback"
        );
      }, 1500);
    } finally {
      setIsLoading(false);
    }
  };

  const confirmApproval = () => {
    if (!summaryData) return;
    if (approvalSentRef.current) return;
    setIsApproved(true);
    setShowApprovalDialog(false);
    setMessages(prev => [...prev, {
      role: "assistant",
      content: "Excelente! O conteúdo foi aprovado e o formulário de chamado foi liberado."
    }]);
    setTimeout(() => fireApproval(summaryData, "ai_summary"), 1500);
  };


  if (!isOpen) {
    return (
      <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="relative flex justify-center py-4">
        <div className="assistant-rotating-border min-w-[200px] flex justify-center">
          <Button 
            className="h-48 w-48 flex flex-col gap-2 items-center justify-center rounded-full p-6 overflow-hidden btn-3d-ai border-none relative z-10"
            onClick={() => setIsOpen(true)}
          >
            <div className="absolute inset-0 opacity-20 pointer-events-none">
              <Sparkles className="h-full w-full animate-pulse" />
            </div>
            <Bot className="h-14 w-14 mb-1 animate-float" />
            <div className="text-center">
              <p className="font-black text-xl tracking-tighter leading-none">ASSISTENTE</p>
              <p className="font-black text-xl tracking-tighter leading-none text-facom-yellow">VIRTUAL</p>
            </div>
            <span className="text-[9px] font-bold opacity-90 uppercase tracking-widest mt-2 max-w-[120px] leading-tight">Clique para iniciar triagem</span>
          </Button>
        </div>
      </motion.div>
    );
  }

  return (
    <Card className="glass-card border-none shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-300 flex flex-col h-[80vh] md:h-[600px] max-h-[90vh]">
      <Dialog open={showApprovalDialog} onOpenChange={setShowApprovalDialog}>
        <DialogContent className="max-w-lg border-none glass-card shadow-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-black uppercase tracking-tight">
              <Sparkles className="h-5 w-5 text-primary" /> Aprovação de Conteúdo
            </DialogTitle>
            <DialogDescription className="font-bold text-xs uppercase tracking-widest opacity-70">Revise o resumo que a IA preparou</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="bg-primary/5 p-4 rounded-xl border border-primary/10">
              <p className="text-[10px] font-black uppercase tracking-widest opacity-50 mb-1">Título Sugerido</p>
              <p className="font-bold text-lg">{summaryData?.title}</p>
            </div>
            {(summaryData?.categoryName || summaryData?.subcategoryName) && (
              <div className="bg-orange-500/10 p-4 rounded-xl border border-orange-500/30">
                <p className="text-[10px] font-black uppercase tracking-widest opacity-60 mb-1">Classificação Sugerida</p>
                <p className="text-sm font-bold">
                  {summaryData?.categoryName || "—"}
                  {summaryData?.subcategoryName ? ` › ${summaryData.subcategoryName}` : ""}
                </p>
                <p className="text-[10px] mt-1 opacity-70">Você poderá confirmar a subcategoria no formulário.</p>
              </div>
            )}
            <div className="bg-muted/30 p-4 rounded-xl border border-border/50">
              <p className="text-[10px] font-black uppercase tracking-widest opacity-50 mb-1">Resumo das Suas Falas</p>
              <div className="text-sm leading-relaxed whitespace-pre-line">{summaryData?.description}</div>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setShowApprovalDialog(false)} className="font-bold uppercase tracking-widest text-xs">Ajustar</Button>
            <Button onClick={confirmApproval} className="btn-3d-ai font-bold uppercase tracking-widest text-xs h-11 px-8"><Check className="mr-2 h-4 w-4" /> Aprovar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <CardHeader className="p-5 border-b bg-primary/5 flex flex-row items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-primary/10 p-2 rounded-xl"><Bot className="h-6 w-6 text-primary animate-pulse" /></div>
          <div>
            <CardTitle className="text-base font-bold text-primary">Triagem Inteligente FACOM</CardTitle>
            <CardDescription className="text-[10px] font-medium uppercase tracking-wider">Assistente em tempo real</CardDescription>
          </div>
        </div>
        <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full hover:bg-destructive/10 hover:text-destructive" onClick={() => setIsOpen(false)}>
          <X className="h-5 w-5" />
        </Button>
      </CardHeader>
      <CardContent className="p-0 flex-1 flex flex-col overflow-hidden">
        <ScrollArea className="flex-1 p-6" ref={scrollRef}>
          <div className="space-y-6">
            <AnimatePresence>
              {messages.map((m, i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 10, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[85%] p-4 rounded-2xl shadow-sm relative ${m.role === "user" ? "bg-primary text-primary-foreground rounded-tr-none" : "bg-muted/80 backdrop-blur-sm rounded-tl-none border border-border/50"}`}>
                    <div className="flex items-center gap-2 mb-2 opacity-70">
                      {m.role === "assistant" ? <Bot className="h-3 w-3" /> : <User className="h-3 w-3" />}
                      <span className="text-[9px] font-bold uppercase tracking-[0.1em]">{m.role === "assistant" ? "IA Técnico" : "Você"}</span>
                    </div>
                    <div className="text-sm leading-relaxed whitespace-pre-line">
                      {m.image_url && <img src={m.image_url} alt="Upload" className="max-w-full h-auto rounded-lg mb-2" />}
                      {m.content}
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            {isLoading && (
              <div className="flex justify-start">
                <div className="bg-muted/50 p-4 rounded-2xl rounded-tl-none border border-border/50 flex items-center gap-3">
                  <div className="flex gap-1">
                    <span className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                    <span className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                    <span className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce"></span>
                  </div>
                  <span className="text-xs font-medium text-muted-foreground">Analisando...</span>
                </div>
              </div>
            )}
            {isApproved && (
              <div className="bg-green-500/10 border border-green-500/20 p-4 rounded-2xl flex items-center gap-3 text-green-700">
                <CheckCircle2 className="h-5 w-5" />
                <div className="text-xs font-bold">Abertura de Chamado Liberada!</div>
              </div>
            )}
          </div>
        </ScrollArea>
        <div className="p-4 border-t bg-muted/20">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); handleSendMessage(); }}>
            <Input 
              autoFocus 
              value={input} 
              onChange={(e) => setInput(e.target.value)} 
              placeholder="Digite sua mensagem..." 
              className="flex-1 bg-background"
              onPaste={handlePaste}
              disabled={isLoading || isApproved}
            />
            <Button variant="outline" size="icon" onClick={() => fileInputRef.current?.click()} disabled={isLoading || isApproved} type="button">
              <Camera className="h-4 w-4" />
            </Button>
            <Button size="icon" disabled={isLoading || isApproved || !input.trim()} type="submit">
              <Send className="h-4 w-4" />
            </Button>
            <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileChange} />
          </form>
        </div>
      </CardContent>
    </Card>
  );
}
