import { useState, useEffect } from "react";
import { useNotificationSystem } from "@/hooks/use-notification-system";
import { supabase } from "@/integrations/supabase/client";
import { 
  Popover, 
  PopoverContent, 
  PopoverTrigger 
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { Bell, Volume2, VolumeX, Settings, Siren } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Switch } from "@/components/ui/switch";

export function NotificationBell() {
  const { settings, updateSettings, playNotificationSound } = useNotificationSystem();
  const [hasNew, setHasNew] = useState(false);

  useEffect(() => {
    // Configurar o canal do Realtime para notificações
    const channel = supabase
      .channel('public:tickets')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'tickets' },
        (payload) => {
          console.log('Novo chamado detectado via Realtime:', payload);
          setHasNew(true);
          playNotificationSound();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [playNotificationSound]);

  const triggerTest = () => {
    setHasNew(true);
    playNotificationSound();
  };

  return (
    <div className="flex items-center gap-2">
      <Popover>
        <PopoverTrigger asChild>
          <div className="relative group">
            <motion.div
              animate={hasNew ? { 
                rotate: [0, -20, 20, -20, 20, 0],
                scale: [1, 1.2, 1.2, 1.2, 1.2, 1]
              } : {}}
              transition={{ 
                duration: 0.5, 
                repeat: hasNew ? Infinity : 0,
                repeatDelay: 1
              }}
            >
              <Button 
                variant="ghost" 
                size="icon" 
                className={`relative h-11 w-11 rounded-xl transition-all ${hasNew ? 'bg-destructive/10 text-destructive shadow-[0_0_15px_rgba(239,68,68,0.4)]' : 'bg-primary/5 hover:bg-primary/10'}`}
                onClick={() => setHasNew(false)}
              >
                <Bell className={`h-6 w-6 ${hasNew ? 'animate-pulse' : ''}`} />
                <AnimatePresence>
                  {hasNew && (
                    <motion.span 
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      exit={{ scale: 0 }}
                      className="absolute top-2 right-2 h-3 w-3 bg-destructive rounded-full border-2 border-background shadow-lg" 
                    />
                  )}
                </AnimatePresence>
              </Button>
            </motion.div>
            
            {/* Tooltip chamativo que aparece quando há notificação */}
            {hasNew && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="absolute -bottom-12 left-1/2 -translate-x-1/2 whitespace-nowrap bg-destructive text-white text-[10px] font-black px-2 py-1 rounded-md uppercase tracking-tighter z-50 shadow-xl"
              >
                Novo Chamado!
              </motion.div>
            )}
          </div>
        </PopoverTrigger>
        <PopoverContent className="w-80 glass-card border-none shadow-2xl p-6" align="end">
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b pb-4">
              <h3 className="font-black text-sm uppercase tracking-widest flex items-center gap-2">
                <Settings className="h-4 w-4" /> Alertas Sonoros
              </h3>
              <Switch 
                checked={settings.enabled} 
                onCheckedChange={(checked) => updateSettings({ enabled: checked })} 
              />
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <Label className="text-[10px] font-bold uppercase tracking-widest opacity-60">Tipo de Sirene</Label>
                <Select 
                  value={settings.soundType} 
                  onValueChange={(val: any) => {
                    updateSettings({ soundType: val });
                    // Toca um preview
                    setTimeout(() => playNotificationSound(), 100);
                  }}
                >
                  <SelectTrigger className="bg-primary/5 border-transparent h-11 rounded-xl">
                    <SelectValue placeholder="Escolha o som" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="police" className="font-bold">🚨 Polícia (Alta Prioridade)</SelectItem>
                    <SelectItem value="ambulance" className="font-bold">🚑 Ambulância (Urgente)</SelectItem>
                    <SelectItem value="notification" className="font-bold">🔔 Sino Padrão</SelectItem>
                    <SelectItem value="none" className="font-bold">🔇 Silencioso</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] font-bold uppercase tracking-widest opacity-60">Volume do Alerta</Label>
                  <span className="text-[10px] font-black">{Math.round(settings.volume * 100)}%</span>
                </div>
                <div className="flex items-center gap-4">
                  {settings.volume === 0 ? <VolumeX className="h-4 w-4 opacity-40" /> : <Volume2 className="h-4 w-4 opacity-40" />}
                  <Slider 
                    value={[settings.volume * 100]} 
                    max={100} 
                    step={1} 
                    onValueChange={(vals) => updateSettings({ volume: vals[0] / 100 })}
                    className="flex-1"
                  />
                </div>
              </div>
            </div>

            <Button 
              variant="outline" 
              className="w-full h-11 rounded-xl font-bold uppercase tracking-widest text-[10px] border-primary/20 hover:bg-primary/5"
              onClick={triggerTest}
            >
              Testar Alerta Crítico
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
