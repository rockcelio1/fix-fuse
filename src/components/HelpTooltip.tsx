import React, { useState, useEffect, useRef } from "react";
import { 
  Tooltip, 
  TooltipContent, 
  TooltipProvider, 
  TooltipTrigger 
} from "@/components/ui/tooltip";
import { supabase } from "@/integrations/supabase/client";
import { Info } from "lucide-react";

interface HelpTooltipProps {
  children: React.ReactNode;
  elementKey: string;
  className?: string;
  showIcon?: boolean;
  overrideData?: { title: string; description: string; how_to_use?: string };
}

export function HelpTooltip({ children, elementKey, className, showIcon = false, overrideData }: HelpTooltipProps) {
  const [data, setData] = useState<{ title: string; description: string; how_to_use: string | null } | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const showTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (overrideData) {
      setData({ ...overrideData, how_to_use: overrideData.how_to_use || null });
      return;
    }

    const fetchTooltip = async () => {
      const { data: tooltip } = await supabase
        .from("help_tooltips")
        .select("title, description, how_to_use")
        .eq("element_key", elementKey)
        .eq("active", true)
        .maybeSingle();
      
      if (tooltip) setData(tooltip);
    };

    fetchTooltip();
  }, [elementKey, overrideData]);

  const handleMouseEnter = () => {
    // Abre imediatamente
    setIsOpen(true);
    
    // Se já houver um timer rodando (para fechar), limpa ele
    if (showTimerRef.current) clearTimeout(showTimerRef.current);
    
    // Configura o timer para fechar APÓS 15 segundos, 
    // cumprindo a determinação de exibição por 15s.
    showTimerRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 15000);
  };

  const handleMouseLeave = () => {
    // Não fechamos no leave para garantir que ele fique visível pelos 15 segundos determinados
  };

  // Limpeza ao desmontar o componente
  useEffect(() => {
    return () => {
      if (showTimerRef.current) clearTimeout(showTimerRef.current);
    };
  }, []);

  if (!data) return <>{children}</>;

  return (
    <TooltipProvider>
      <Tooltip open={isOpen} onOpenChange={setIsOpen}>
        <TooltipTrigger asChild>
          <div 
            className={`inline-flex items-center gap-1 ${className}`}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
          >
            {children}
            {showIcon && <Info className="h-3 w-3 opacity-50" />}
          </div>
        </TooltipTrigger>
        <TooltipContent 
          sideOffset={10}
          className="p-0 max-w-[280px] border-none bg-transparent shadow-2xl animate-in fade-in zoom-in duration-200"
        >
          <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-background/95 backdrop-blur-xl shadow-[0_20px_50px_rgba(0,0,0,0.3)]">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary via-facom-orange to-primary animate-shimmer" />
            
            <div className="p-4 space-y-3">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-primary/10">
                  <Info className="h-4 w-4 text-primary" />
                </div>
                <h4 className="font-black text-xs text-foreground uppercase tracking-tighter leading-none">
                  {data.title}
                </h4>
              </div>

              <div className="space-y-2.5">
                <div className="space-y-1">
                  <p className="text-[9px] font-black uppercase tracking-[0.15em] text-primary/60 flex items-center gap-1.5">
                    <span className="h-1 w-1 rounded-full bg-primary" />
                    O que faz
                  </p>
                  <p className="text-[11px] leading-relaxed font-medium text-muted-foreground">
                    {data.description}
                  </p>
                </div>

                {data.how_to_use && (
                  <div className="space-y-1 pt-1.5 border-t border-primary/5">
                    <p className="text-[9px] font-black uppercase tracking-[0.15em] text-facom-orange/60 flex items-center gap-1.5">
                      <span className="h-1 w-1 rounded-full bg-facom-orange" />
                      Dica de Uso
                    </p>
                    <p className="text-[11px] leading-relaxed font-medium text-muted-foreground italic">
                      {data.how_to_use}
                    </p>
                  </div>
                )}
              </div>
            </div>
            
            <div className="bg-primary/5 px-4 py-2 flex items-center justify-between border-t border-primary/5">
              <span className="text-[8px] font-black uppercase tracking-widest opacity-40">Assistente Jarvis</span>
              <div className="flex gap-0.5">
                <div className="w-1 h-1 rounded-full bg-primary/40" />
                <div className="w-1 h-1 rounded-full bg-primary/20" />
                <div className="w-1 h-1 rounded-full bg-primary/10" />
              </div>
            </div>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
