import React, { useState, useEffect } from "react";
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
  }, [elementKey]);

  if (!data) return <>{children}</>;

  return (
    <TooltipProvider>
      <Tooltip delayDuration={300}>
        <TooltipTrigger asChild>
          <div className={`inline-flex items-center gap-1 ${className}`}>
            {children}
            {showIcon && <Info className="h-3 w-3 opacity-50" />}
          </div>
        </TooltipTrigger>
        <TooltipContent className="p-4 max-w-xs border-primary/20 bg-background shadow-xl">
          <div className="space-y-2">
            <h4 className="font-bold text-sm text-primary uppercase tracking-tight">{data.title}</h4>
            <div className="space-y-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest opacity-50">Para que serve</p>
                <p className="text-xs">{data.description}</p>
              </div>
              {data.how_to_use && (
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest opacity-50">Como usar</p>
                  <p className="text-xs">{data.how_to_use}</p>
                </div>
              )}
            </div>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
