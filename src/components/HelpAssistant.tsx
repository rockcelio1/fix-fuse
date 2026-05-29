import React, { useState } from "react";
import { 
  Popover, 
  PopoverContent, 
  PopoverTrigger 
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { 
  HelpCircle, 
  BookOpen, 
  PlayCircle, 
  Search, 
  Bot, 
  MessageSquare, 
  ChevronRight,
  Book,
  X
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { motion, AnimatePresence } from "framer-motion";
import { HelpTutorial } from "./HelpTutorial";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export function HelpAssistant() {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"menu" | "search" | "manual">("menu");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isTutorialOpen, setIsTutorialOpen] = useState(false);
  const navigate = useNavigate();

  React.useEffect(() => {
    const delayDebounceFn = setTimeout(async () => {
      if (searchQuery.length >= 3) {
        setIsSearching(true);
        const { data } = await supabase
          .from("help_articles")
          .select("*")
          .or(`title.ilike.%${searchQuery}%,content.ilike.%${searchQuery}%`)
          .eq("active", true)
          .limit(5);
        
        setSearchResults(data || []);
        setIsSearching(false);
      } else {
        setSearchResults([]);
      }
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  const menuItems = [
    { 
      id: "start", 
      title: "Comece por aqui", 
      icon: BookOpen, 
      color: "text-blue-500",
      action: () => {
        setIsTutorialOpen(true);
        setIsOpen(false);
      }
    },
    { 
      id: "opening", 
      title: "Como abrir um chamado", 
      icon: PlayCircle, 
      color: "text-green-500",
      action: () => {
        navigate({ to: "/tickets/new" });
        setIsOpen(false);
      }
    },
    { 
      id: "tracking", 
      title: "Como acompanhar meus chamados", 
      icon: MessageSquare, 
      color: "text-orange-500",
      action: () => {
        navigate({ to: "/tickets" });
        setIsOpen(false);
      }
    },
    { 
      id: "ia", 
      title: "Como usar o atendimento com IA", 
      icon: Bot, 
      color: "text-purple-500",
      action: () => {
        navigate({ to: "/tickets/new" });
        setIsOpen(false);
      }
    },
    { 
      id: "kb", 
      title: "Como consultar a base de conhecimento", 
      icon: Search, 
      color: "text-pink-500",
      action: () => {
        navigate({ to: "/knowledge" });
        setIsOpen(false);
      }
    },
    { id: "tutorial", title: "Tutorial Animado", icon: PlayCircle, color: "text-primary", action: () => { setIsTutorialOpen(true); setIsOpen(false); } },
    { 
      id: "manual", 
      title: "Manual Completo", 
      icon: Book, 
      color: "text-indigo-500",
      action: () => {
        navigate({ to: "/knowledge" });
        setIsOpen(false);
      }
    },
  ];

  return (
    <div className="fixed bottom-8 right-8 z-[50]">
      <HelpTutorial open={isTutorialOpen} onOpenChange={setIsTutorialOpen} />
      
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <div className="assistant-rotating-border cursor-pointer">
            <Button 
              className="h-24 w-24 rounded-full shadow-2xl btn-3d bg-primary hover:bg-primary/90 p-0 flex flex-col items-center justify-center gap-1 border-none"
              onClick={() => setIsOpen(true)}
            >
              <Bot className="h-10 w-10 animate-float" />
              <div className="flex flex-col items-center leading-tight">
                <span className="text-[11px] font-black uppercase tracking-tighter">Assistente</span>
                <span className="text-[11px] font-black uppercase tracking-tighter text-facom-yellow">Virtual</span>
              </div>
            </Button>
          </div>
        </PopoverTrigger>


        <PopoverContent className="w-80 p-0 border-none glass-card shadow-2xl mr-4 mb-4 overflow-hidden" side="top" align="end">
          <div className="bg-primary p-4 text-primary-foreground flex justify-between items-center">
            <div className="flex items-center gap-2">
              <HelpCircle className="h-5 w-5" />
              <h3 className="font-black uppercase tracking-tighter">Central de Ajuda</h3>
            </div>
            <Button variant="ghost" size="icon" className="h-6 w-6 text-white hover:bg-white/10" onClick={() => setIsOpen(false)}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div className="p-4 border-b bg-muted/20">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder="Pesquisar dúvida..." 
                className="pl-9 h-10 text-xs rounded-xl border-primary/10"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (e.target.value) setActiveTab("search");
                  else setActiveTab("menu");
                }}
              />
            </div>
          </div>

          <ScrollArea className="h-[400px]">
            <div className="p-2 space-y-1">
              <AnimatePresence mode="wait">
                {activeTab === "menu" && (
                  <motion.div 
                    initial={{ opacity: 0, x: -10 }} 
                    animate={{ opacity: 1, x: 0 }} 
                    exit={{ opacity: 0, x: 10 }}
                    className="space-y-1"
                  >
                    {menuItems.map((item) => (
                      <Button 
                        key={item.id}
                        variant="ghost" 
                        className="w-full justify-start h-12 rounded-xl group hover:bg-primary/5 px-3"
                        onClick={item.action}
                      >
                        <item.icon className={`h-5 w-5 mr-3 shrink-0 ${item.color}`} />
                        <span className="text-xs font-bold flex-1 text-left">{item.title}</span>
                        <ChevronRight className="h-4 w-4 opacity-0 group-hover:opacity-100 transition-all text-primary" />
                      </Button>
                    ))}
                  </motion.div>
                )}
                
                {activeTab === "search" && (
                  <motion.div 
                    initial={{ opacity: 0, x: -10 }} 
                    animate={{ opacity: 1, x: 0 }}
                    className="p-2 space-y-1"
                  >
                    {isSearching ? (
                      <div className="p-8 text-center">
                        <div className="h-6 w-6 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                        <p className="text-[10px] font-bold uppercase opacity-50">Buscando na base...</p>
                      </div>
                    ) : searchResults.length > 0 ? (
                      searchResults.map((article) => (
                        <Button 
                          key={article.id}
                          variant="ghost" 
                          className="w-full justify-start h-auto py-3 rounded-xl hover:bg-primary/5 px-3 flex flex-col items-start"
                          onClick={() => navigate({ to: "/knowledge" })}
                        >
                          <span className="text-xs font-bold text-left">{article.title}</span>
                          <span className="text-[10px] opacity-50 text-left line-clamp-1">{article.category}</span>
                        </Button>
                      ))
                    ) : (
                      <div className="p-8 text-center space-y-2">
                        <div className="bg-muted p-4 rounded-2xl inline-block">
                          <Search className="h-6 w-6 text-muted-foreground opacity-30" />
                        </div>
                        <p className="text-xs font-bold text-muted-foreground">Nenhum resultado para "{searchQuery}"</p>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </ScrollArea>

          <div className="p-4 border-t bg-muted/30 text-center">
            <p className="text-[9px] font-black uppercase tracking-widest opacity-50 mb-2">Precisa de mais ajuda?</p>
            <Button 
              variant="outline" 
              size="sm" 
              className="w-full text-[10px] font-bold uppercase tracking-widest h-10 border-primary/20 hover:bg-primary/5"
              onClick={() => window.open('https://wa.me/5527999220732', '_blank')}
            >
              Falar com o técnico CELIO 27 999220732
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
