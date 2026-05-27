import { useState, useEffect } from "react";
import { useNotificationSystem } from "@/hooks/use-notification-system";
import { supabase } from "@/integrations/supabase/client";
import { browserNotifications } from "@/utils/browserNotifications";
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
import { toast } from "sonner";

export function NotificationBell() {
  const { settings, updateSettings, playNotificationSound, stopAllSounds } = useNotificationSystem();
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
          // Tocar som contínuo para novos chamados
          playNotificationSound(undefined, true);
          
          // Notificar navegador
          browserNotifications.notify("🚨 NOVO CHAMADO", `O chamado ${payload.new.ticket_number} foi aberto.`);
          
          toast.error("ALERTA: Novo chamado aberto no sistema!", {
            duration: 10000,
            position: "top-center",
            style: { backgroundColor: "#ef4444", color: "white", fontWeight: "bold" }
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [playNotificationSound]);

  const handleClear = () => {
    setHasNew(false);
    stopAllSounds();
  };

  const triggerTest = () => {
    setHasNew(true);
    playNotificationSound(undefined, true);
  };

  return (
    <div className="flex items-center gap-2">
      <Popover>
        <PopoverTrigger asChild>
          <div className="relative group">
            <motion.div
              animate={hasNew ? { 
                rotate: [0, -25, 25, -25, 25, 0],
                scale: [1, 1.3, 1.3, 1.3, 1.3, 1]
              } : {}}
              transition={{ 
                duration: 0.4, 
                repeat: hasNew ? Infinity : 0,
                repeatDelay: 0.5
              }}
            >
              <Button 
                variant="ghost" 
                size="icon" 
                className={`relative h-11 w-11 rounded-xl transition-all ${hasNew ? 'bg-red-600 text-white shadow-[0_0_30px_rgba(220,38,38,1)] border-2 border-white' : 'bg-primary/5 hover:bg-primary/10'}`}
                onClick={handleClear}
              >
                <Bell className={`h-6 w-6 ${hasNew ? 'animate-pulse' : ''}`} />
                <AnimatePresence>
                  {hasNew && (
                    <motion.span 
                      initial={{ scale: 0 }}
                      animate={{ scale: 1.5 }}
                      exit={{ scale: 0 }}
                      className="absolute -top-1 -right-1 h-5 w-5 bg-white text-red-600 text-[10px] font-black flex items-center justify-center rounded-full border-2 border-red-600 shadow-lg" 
                    >
                      !
                    </motion.span>
                  )}
                </AnimatePresence>
              </Button>
            </motion.div>
            
            <AnimatePresence>
              {hasNew && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.5, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.5, y: 20 }}
                  className="fixed top-24 right-8 bg-red-600 text-white p-4 rounded-2xl shadow-[0_0_50px_rgba(220,38,38,0.5)] border-4 border-white z-[100] flex items-center gap-4 min-w-[300px]"
                >
                  <div className="bg-white p-2 rounded-xl">
                    <Siren className="h-8 w-8 text-red-600 animate-bounce" />
                  </div>
                  <div className="flex-1">
                    <h4 className="font-black uppercase tracking-tighter text-lg leading-none">ALERTA CRÍTICO!</h4>
                    <p className="text-xs font-bold opacity-90 mt-1">NOVO CHAMADO RECEBIDO NO SISTEMA</p>
                  </div>
                  <Button 
                    size="sm" 
                    variant="ghost" 
                    className="hover:bg-white/20 text-white"
                    onClick={handleClear}
                  >
                    OK
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>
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
                    // Toca um preview usando o som selecionado
                    setTimeout(() => playNotificationSound(val), 100);
                  }}
                >
                  <SelectTrigger className="bg-primary/5 border-transparent h-11 rounded-xl">
                    <SelectValue placeholder="Escolha o som" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="police" className="font-bold">🚨 Polícia (Alta Prioridade)</SelectItem>
                    <SelectItem value="ambulance" className="font-bold">🚑 Ambulância (Urgente)</SelectItem>
                    <SelectItem value="notification" className="font-bold">🔔 Beep (Sino Padrão)</SelectItem>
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
