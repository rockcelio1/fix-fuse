import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Bot, User, Send, Sparkles, MessageSquare, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

interface Message {
  role: "user" | "assistant";
  content: string;
}

export function TicketAIConsultant() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Olá! Sou seu assistente de suporte inteligente. Antes de abrir um chamado, descreva seu problema e verei se consigo te ajudar a resolver agora mesmo."
    }
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSendMessage = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim();
    setInput("");
    setMessages(prev => [...prev, { role: "user", content: userMessage }]);
    setIsLoading(true);

    try {
      const { data, error } = await supabase.functions.invoke("chat-with-ai", {
        body: { 
          message: userMessage,
          history: messages.slice(-5) // Send last few messages for context
        }
      });

      if (error) throw error;

      setMessages(prev => [...prev, { role: "assistant", content: data.reply }]);
    } catch (error) {
      console.error("AI Error:", error);
      toast.error("O assistente de IA está temporariamente indisponível.");
      setMessages(prev => [...prev, { 
        role: "assistant", 
        content: "Desculpe, tive um problema técnico. Você pode tentar novamente ou prosseguir com a abertura do chamado se for urgente." 
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) {
    return (
      <Card className="bg-primary/5 border-primary/20 cursor-pointer hover:bg-primary/10 transition-colors" onClick={() => setIsOpen(true)}>
        <CardContent className="p-4 flex items-center gap-4">
          <div className="bg-primary text-primary-foreground p-2 rounded-full">
            <Bot className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h3 className="font-semibold text-sm">Dúvida rápida? Fale com a IA</h3>
            <p className="text-xs text-muted-foreground">Tente resolver sem esperar por um técnico.</p>
          </div>
          <Sparkles className="h-4 w-4 text-primary animate-pulse" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-primary/20 shadow-lg animate-in fade-in slide-in-from-top-2">
      <CardHeader className="p-4 border-b flex flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <Bot className="h-5 w-5 text-primary" />
          <div>
            <CardTitle className="text-sm">Assistente Inteligente FACOM</CardTitle>
            <CardDescription className="text-[10px]">IA para resolução rápida</CardDescription>
          </div>
        </div>
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setIsOpen(false)}>
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        <ScrollArea className="h-[300px] p-4">
          <div className="space-y-4">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] p-3 rounded-lg text-sm ${
                  m.role === "user" 
                    ? "bg-primary text-primary-foreground ml-4" 
                    : "bg-muted mr-4"
                }`}>
                  <div className="flex items-center gap-2 mb-1">
                    {m.role === "assistant" ? <Bot className="h-3 w-3" /> : <User className="h-3 w-3" />}
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-70">
                      {m.role === "assistant" ? "Assistente IA" : "Você"}
                    </span>
                  </div>
                  {m.content}
                </div>
              </div>
            ))}
            {isLoading && (
              <div className="flex justify-start">
                <div className="bg-muted p-3 rounded-lg text-sm animate-pulse flex items-center gap-2">
                  <Bot className="h-3 w-3" />
                  <span>Pensando em uma solução...</span>
                </div>
              </div>
            )}
          </div>
        </ScrollArea>
        <div className="p-4 border-t bg-muted/30">
          <form 
            className="flex gap-2" 
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
          >
            <Input 
              placeholder="Digite seu problema aqui..." 
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isLoading}
              className="bg-background"
            />
            <Button type="submit" size="icon" disabled={isLoading || !input.trim()}>
              <Send className="h-4 w-4" />
            </Button>
          </form>
          <p className="text-[9px] text-muted-foreground text-center mt-2">
            A IA pode fornecer soluções genéricas. Caso não resolva, clique em "Novo Chamado".
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
