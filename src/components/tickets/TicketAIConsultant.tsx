import { useState, useEffect, useRef, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Bot, User, Send, Sparkles, MessageSquare, X, CheckCircle2, AlertTriangle, Paperclip, ImageIcon, Camera, Check, AlertCircle } from "lucide-react";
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
  onApproval?: (data: { title: string; description: string }) => void;
}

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
  const [summaryData, setSummaryData] = useState<{ title: string; description: string } | null>(null);
  const [showApprovalDialog, setShowApprovalDialog] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const INACTIVITY_LIMIT = 5 * 60 * 1000; // 5 minutos
  const WARNING_LIMIT = 4 * 60 * 1000; // 4 minutos para o aviso

  const playBeep = () => {
    if (beepEnabled) {
      const soundPath = beepSound.startsWith('/') ? beepSound : `/sounds/${beepSound}.mp3`;
      const audio = new Audio(soundPath);
      audio.play().catch(e => console.warn("Erro ao tocar beep (interação necessária):", e));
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
    loadAISettings();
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
      setTimeout(() => {
        scrollToBottom();
      }, 100);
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
          break; // Processa apenas uma imagem por vez
        }
      }
    }
    
    if (foundImage) {
      e.preventDefault(); // Evita colar o conteúdo de texto se houver imagem
    }
  };

  const handleSendMessage = async () => {
    if (!input.trim() || isLoading || isApproved) return;

    const userMessage = input.trim();
    setInput("");
    setMessages(prev => [...prev, { role: "user", content: userMessage }]);
    playBeep(); // Emite som ao usuário enviar mensagem
    setIsLoading(true);
    setLastInteraction(Date.now());
    setIsWarningSent(false);

    try {
      const { data, error } = await supabase.functions.invoke("chat-with-ai", {
        body: { 
          message: userMessage,
          history: messages.slice(-10),
          systemPrompt: `Você é o assistente técnico da FACOM. 
          Sempre comece sua primeira interação com o cumprimento correto para o horário atual do usuário (${getTimeGreeting()}). 
          Objetivo: Fazer uma triagem. 
          1. Se o problema for simples, tente resolver.
          2. Se o problema exigir um técnico, você DEVE gerar um resumo formatado para o chamado e incluir [SOLICITAR_APROVACAO] seguido do resumo.
          3. O resumo deve conter apenas as informações essenciais baseadas no que o CLIENTE falou, adequadas para um técnico.
          4. No final do resumo, pergunte ao usuário se ele está de acordo.
          5. Use uma linguagem técnica mas amigável.`
        }
      });

      if (error) throw error;

      let reply = data.reply;
      if (reply.includes("[SOLICITAR_APROVACAO]")) {
        const parts = reply.split("[SOLICITAR_APROVACAO]");
        const assistantText = parts[0].trim();
        const summary = parts[1].trim();
        
        setMessages(prev => [...prev, { role: "assistant", content: assistantText || "Entendido. Preparei um resumo do seu chamado para aprovação:" }]);
        
        // Simular o resumo formatado como uma mensagem especial ou setar para o dialog
        const lines = summary.split("\n");
        const title = lines[0].replace(/Título:|Assunto:/i, "").trim() || userMessage.slice(0, 50);
        const description = summary;

        setSummaryData({ title, description });
        setShowApprovalDialog(true);
      } else {
        setMessages(prev => [...prev, { role: "assistant", content: reply }]);
      }
    } catch (error) {
      console.error("AI Error:", error);
      toast.error("O assistente de IA está temporariamente indisponível.");
      setMessages(prev => [...prev, { 
        role: "assistant", 
        content: "Desculpe, tive um problema técnico. Como é algo urgente, vou liberar a abertura do chamado para você." 
      }]);
      setIsApproved(true);
      setTimeout(() => {
        if (onApproval) {
          onApproval({ title: "Problema Técnico", description: "O assistente de IA falhou, mas o usuário reportou um problema." });
        }
      }, 1500);
    } finally {
      setIsLoading(false);
    }
  };

  const confirmApproval = () => {
    if (summaryData && onApproval) {
      setIsApproved(true);
      setShowApprovalDialog(false);
      setMessages(prev => [...prev, { 
        role: "assistant", 
        content: "Excelente! O conteúdo foi aprovado e o formulário de chamado foi liberado com o seu resumo." 
      }]);
      setTimeout(() => {
        onApproval(summaryData);
      }, 1500);
    }
  };

  if (!isOpen) {
    return (
      <motion.div 
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        className="relative flex justify-center py-4"
      >
        <div className="assistant-rotating-border">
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
              <Sparkles className="h-5 w-5 text-primary" />
              Aprovação de Conteúdo
            </DialogTitle>
            <DialogDescription className="font-bold text-xs uppercase tracking-widest opacity-70">
              Revise o resumo que a IA preparou com base no seu relato
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="bg-primary/5 p-4 rounded-xl border border-primary/10">
              <p className="text-[10px] font-black uppercase tracking-widest opacity-50 mb-1">Título Sugerido</p>
              <p className="font-bold text-lg">{summaryData?.title}</p>
            </div>
            <div className="bg-muted/30 p-4 rounded-xl border border-border/50">
              <p className="text-[10px] font-black uppercase tracking-widest opacity-50 mb-1">Resumo das Suas Falas</p>
              <div className="text-sm leading-relaxed whitespace-pre-line">
                {summaryData?.description}
              </div>
            </div>
            <div className="flex items-center gap-2 p-3 bg-blue-50/50 rounded-lg border border-blue-100 text-blue-700">
              <AlertCircle className="h-4 w-4" />
              <p className="text-[10px] font-bold uppercase">Ao aprovar, este conteúdo será usado para abrir seu chamado.</p>
            </div>
          </div>
          
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setShowApprovalDialog(false)} className="font-bold uppercase tracking-widest text-xs">Ajustar com a IA</Button>
            <Button onClick={confirmApproval} className="btn-3d-ai font-bold uppercase tracking-widest text-xs h-11 px-8">
              <Check className="mr-2 h-4 w-4" /> Estou de Acordo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <CardHeader className="p-5 border-b bg-primary/5 flex flex-row items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-primary/10 p-2 rounded-xl">
            <Bot className="h-6 w-6 text-primary animate-pulse" />
          </div>
          <div>
            <CardTitle className="text-base font-bold text-primary">Triagem Inteligente FACOM</CardTitle>
            <CardDescription className="text-[10px] font-medium uppercase tracking-wider">Assistente em tempo real</CardDescription>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button 
            variant="ghost" 
            size="icon" 
            className={`h-9 w-9 rounded-full ${!beepEnabled ? 'text-muted-foreground' : 'text-primary'}`}
            onClick={() => setBeepEnabled(!beepEnabled)}
            title={beepEnabled ? "Silenciar IA" : "Ativar som da IA"}
          >
            {beepEnabled ? <motion.div animate={{ rotate: [0, -10, 10, 0] }} transition={{ repeat: Infinity, duration: 2 }}><Bot className="h-5 w-5" /></motion.div> : <X className="h-5 w-5" />}
          </Button>
          <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full hover:bg-destructive/10 hover:text-destructive" onClick={() => setIsOpen(false)}>
            <X className="h-5 w-5" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-0 flex-1 flex flex-col overflow-hidden">
        <ScrollArea className="flex-1 p-6" ref={scrollRef}>
          <div className="space-y-6">
            <AnimatePresence>
              {messages.map((m, i) => (
                <motion.div 
                  key={i} 
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div className={`max-w-[85%] p-4 rounded-2xl shadow-sm relative ${
                    m.role === "user" 
                      ? "bg-primary text-primary-foreground rounded-tr-none" 
                      : "bg-muted/80 backdrop-blur-sm rounded-tl-none border border-border/50"
                  }`}>
                    <div className="flex items-center gap-2 mb-2 opacity-70">
                      {m.role === "assistant" ? <Bot className="h-3 w-3" /> : <User className="h-3 w-3" />}
                      <span className="text-[9px] font-bold uppercase tracking-[0.1em]">
                        {m.role === "assistant" ? "IA Técnico" : "Você"}
                      </span>
                    </div>
                    <div className="text-sm leading-relaxed whitespace-pre-line">
                      {m.image_url && (
                        <div className="mb-3 rounded-lg overflow-hidden border border-white/20 shadow-md">
                          <img 
                            src={m.image_url} 
                            alt="Upload do usuário" 
                            className="max-w-full h-auto cursor-pointer hover:scale-105 transition-transform" 
                            onClick={() => window.open(m.image_url, '_blank')}
                          />
                        </div>
                      )}
                      {m.content.split('\n').map((line, index) => (
                        <div key={index} className={line.trim().startsWith('-') || /^\d+\./.test(line.trim()) ? "ml-2 mt-1" : ""}>
                          {line}
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            
            {isLoading && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex justify-start"
              >
                <div className="bg-muted/50 p-4 rounded-2xl rounded-tl-none border border-border/50 flex items-center gap-3">
                  <div className="flex gap-1">
                    <span className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                    <span className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                    <span className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce"></span>
                  </div>
                  <span className="text-xs font-medium text-muted-foreground">Analisando sua solicitação...</span>
                </div>
              </motion.div>
            )}

        <div className="p-4 border-t bg-muted/20">
          <div className="flex gap-2">
            <Input
              autoFocus
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Digite sua mensagem..."
              className="flex-1 bg-background"
              onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleSendMessage()}
              disabled={isLoading || isApproved}
            />
            <Button 
              size="icon" 
              onClick={handleSendMessage} 
              disabled={isLoading || isApproved || !input.trim()}
              className="shrink-0"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardContent>
                className="bg-green-500/10 border border-green-500/20 p-4 rounded-2xl flex items-center gap-3 text-green-700 dark:text-green-400"
              >
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <div className="text-xs">
                  <p className="font-bold">Abertura de Chamado Liberada!</p>
                  <p className="opacity-80">Identifiquei que este problema requer intervenção técnica.</p>
                </div>
              </motion.div>
            )}
          </div>
        </ScrollArea>
        
        <div className="p-6 border-t bg-muted/20">
          <input 
            type="file" 
            ref={fileInputRef} 
            className="hidden" 
            accept="image/*" 
            onChange={handleFileChange}
          />
          {!isApproved ? (
            <form 
              className="flex gap-3" 
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
            >
              <div className="flex-1 flex gap-2">
                <Input 
                  placeholder="Descreva o problema aqui (você pode colar prints)..." 
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    setLastInteraction(Date.now());
                    setIsWarningSent(false);
                  }}
                  onPaste={handlePaste}
                  disabled={isLoading}
                  className="h-12 bg-background border-4 border-orange-500 animate-pulse focus-visible:ring-primary shadow-inner font-bold flex-1"
                />
                <Button 
                  type="button" 
                  variant="outline" 
                  size="icon" 
                  className="h-12 w-12 shrink-0 bg-background border-2 border-primary/20 text-primary hover:bg-primary/5"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isLoading}
                >
                  <Camera className="h-5 w-5" />
                </Button>
              </div>
              <Button 
                type="submit" 
                size="icon" 
                disabled={isLoading || !input.trim()}
                className="h-12 w-12 rounded-xl btn-3d bg-primary hover:bg-primary/90"
              >
                <Send className="h-5 w-5" />
              </Button>
            </form>
          ) : (
            <div className="text-center space-y-3">
              <p className="text-sm font-semibold text-primary animate-pulse">Redirecionando para o formulário...</p>
              <Button variant="outline" className="w-full h-12 rounded-xl" onClick={() => setIsApproved(false)}>
                Reiniciar Conversa
              </Button>
            </div>
          )}
          <div className="flex items-center justify-center gap-2 mt-4 opacity-50">
            <AlertTriangle className="h-3 w-3" />
            <p className="text-[9px] font-medium uppercase tracking-wider">
              IA treinada para suporte FACOM v2.0
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
