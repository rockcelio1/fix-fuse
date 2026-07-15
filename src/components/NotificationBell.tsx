import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useNotificationSystem } from "@/hooks/use-notification-system";
import { useAlertIntervals, pickIntervalMinutes } from "@/hooks/use-alert-intervals";
import { useNotificationProcessing } from "@/hooks/use-notification-processing";
import { useCurrentUser } from "@/hooks/use-current-user";
import { supabase } from "@/integrations/supabase/client";
import { notificationsService } from "@/services/notifications.service";
import { handleError } from "@/lib/errors";
import { formatTicketNumber } from "@/lib/utils";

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
import { Bell, Volume2, VolumeX, Settings, Siren, Trash2, Check, Clock, Mail, Monitor, Loader2, Info } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { format } from "date-fns";
import { HelpTooltip } from "./HelpTooltip";



export function NotificationBell() {
  const navigate = useNavigate();
  const { settings, updateSettings, playNotificationSound, stopAllSounds, locked } = useNotificationSystem();
  const { intervals } = useAlertIntervals();
  const { user } = useCurrentUser();
  const { paused: notificationsPaused } = useNotificationProcessing();
  const pausedRef = useRef(false);
  
  useEffect(() => { 
    pausedRef.current = notificationsPaused; 
    if (notificationsPaused) stopAllSounds(); 
  }, [notificationsPaused, stopAllSounds]);

  const [hasNew, setHasNew] = useState(false);
  type AlertItem = { id: string; title: string; content: string; related_id?: string | null; type_id?: string | null };
  const [pendingAlerts, setPendingAlerts] = useState<AlertItem[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // Per-notification re-alert state (id -> last alert timestamp)
  const lastAlertedRef = useRef<Record<string, number>>({});
  const [pulsingId, setPulsingId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any | null>(null);



  // Notificação permanece em tela até o usuário clicar em OK (ciência explícita).
  // Não há auto-hide: a regra de negócio exige acknowledgement manual,
  // garantindo que o som siga tocando até a confirmação.

  const shownLoginAlertRef = useRef(false);

  const fetchNotifications = async () => {
    if (!user?.id) return;
    setLoading(true);
    const res = await notificationsService.listInbox(user.id, 20);
    if (!res.ok) {
      handleError(new Error(res.error.message), { context: "notifications.listInbox", silent: true });
      setLoading(false);
      return;
    }
    const list = res.data || [];
    setNotifications(list);
    const unread = list.filter((n: any) => !n.read_at);
    setUnreadCount(unread.length);
    setLoading(false);

    // Ao logar (primeira carga da sessão): apenas sincroniza o contador com
    // o número real de notificações não lidas persistidas no banco. NÃO toca
    // som nem exibe modal — som/alerta visual só são acionados por INSERT em
    // tempo real (novas notificações), evitando barulho para itens antigos.
    if (!shownLoginAlertRef.current) {
      shownLoginAlertRef.current = true;
    }
  };


  // Heurística simples para identificar a categoria de uma notificação
  // sem depender de coluna específica no banco de dados.
  const isIssueReportNotification = (n: any) => {
    const haystack = `${n?.title || ''} ${n?.content || ''} ${n?.category || ''} ${n?.type || ''}`.toLowerCase();
    return haystack.includes('relat') || haystack.includes('issue') || haystack.includes('erro');
  };

  const isTicketNotification = (n: any) => {
    const haystack = `${n?.title || ''} ${n?.content || ''} ${n?.category || ''} ${n?.type || ''}`.toLowerCase();
    return haystack.includes('chamado') || haystack.includes('ticket');
  };

  useEffect(() => {
    if (!user?.id) return;

    fetchNotifications();

    // Canais únicos por instância para evitar conflito de subscribe em StrictMode
    const uid = Math.random().toString(36).slice(2);
    
    // Assinar notificações (já existente)
    const channel = supabase
      .channel(`in_app_notifications:${user.id}:${uid}`)
      .on(
        'postgres_changes',
        { 
          event: 'INSERT', 
          schema: 'public', 
          table: 'in_app_notifications', 
          filter: `user_id=eq.${user.id}` 
        },
        async (payload) => {
          console.log('Nova notificação in-app:', payload);
          const newNotif = payload.new as any;
          
          setNotifications(prev => {
            if (prev.some(n => n.id === newNotif.id)) return prev;
            return [newNotif, ...prev];
          });
          setUnreadCount(c => c + 1);
          setHasNew(true);
          setPendingAlerts(prev => prev.some(a => a.id === newNotif.id) ? prev : [...prev, { id: newNotif.id, title: newNotif.title, content: newNotif.content, related_id: newNotif.related_id, type_id: newNotif.type_id }]);

          if (pausedRef.current) return;

          // Verifica preferência de som por evento (configurável por usuário)
          let shouldPlay = true;
          if (newNotif.event_key) {
            try {
              const { data: pref } = await supabase.rpc('should_play_notification_sound' as any, {
                p_user_id: user.id,
                p_event_key: newNotif.event_key,
              });
              shouldPlay = pref !== false;
            } catch { /* default true */ }
          }

          if (newNotif.event_key) {
             const { data: alreadyPlayed } = await supabase
               .from('notification_logs')
               .select('id')
               .eq('event_key', newNotif.event_key)
               .eq('event_type', 'notification_sound_played')
               .maybeSingle();

             if (!alreadyPlayed) {
               if (shouldPlay) playNotificationSound(undefined, true);
               await supabase.from('notification_logs').insert({
                 user_id: user.id,
                 event_key: newNotif.event_key,
                 event_type: 'notification_sound_played',
                 status: 'success'
               });
             } else {
               console.log('Som já reproduzido para esta event_key:', newNotif.event_key);
             }
          } else if (shouldPlay) {
            playNotificationSound(undefined, true);
          }

          browserNotifications.notify(newNotif.title, newNotif.content);
          
          // Registrar último evento visualizado
          await supabase.from('profiles').update({ 
            last_notification_seen_at: new Date().toISOString() 
          } as any).eq('id', user.id);
        }
      )
      .subscribe();

    // Assinar mudanças nos chamados para Admin (cpd@facom.com.br)
    let adminTicketsChannel: any = null;
    if (user.email === 'cpd@facom.com.br') {
      adminTicketsChannel = supabase
        .channel(`admin_tickets:${uid}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'tickets' },
          (payload) => {
            console.log('Administrador detectou novo chamado:', payload);
            if (pausedRef.current) return;
            setHasNew(true);
            const t = payload.new as any;
            setPendingAlerts(prev => [...prev, {
              id: `admin-ticket-${t.id}`,
              title: "NOVO CHAMADO ABERTO",
              content: `Chamado #${formatTicketNumber(t.ticket_number)}: ${t.title}`,
              related_id: t.id,
            }]);
            playNotificationSound(undefined, true);
          }
        )
        .subscribe();
    }

    // Fallback Polling (120s, somente com aba visível). Realtime já cobre
    // INSERT em tempo real; o polling existe apenas para reconciliar caso o
    // WebSocket caia. Intervalo dobrado para reduzir carga em produção.
    const pollingInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchNotifications();
      }
    }, 120_000);

    return () => {
      supabase.removeChannel(channel);
      if (adminTicketsChannel) supabase.removeChannel(adminTicketsChannel);
      window.clearInterval(pollingInterval);
    };
    // Dependência estável: re-subscrever apenas quando o usuário muda evita
    // recriar canais/intervals a cada render (causa-raiz de milhões de queries).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);


  const markAsRead = async (id: string) => {
    try {
      await notificationsService.markAsRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)));
      setUnreadCount((c) => {
        const next = Math.max(0, c - 1);
        // Só silencia quando TODOS os alertas pendentes forem abertos.
        if (next === 0) {
          setHasNew(false);
          stopAllSounds();
        }
        return next;
      });
    } catch (err) {
      handleError(err, { context: "notifications.markAsRead" });
    }
  };

  const markAllAsRead = async () => {
    if (!user?.id) return;
    try {
      await notificationsService.markAllRead(user.id);
      setNotifications((prev) => prev.map((n) => ({ ...n, read_at: new Date().toISOString() })));
      setUnreadCount(0);
      setHasNew(false);
      stopAllSounds();
    } catch (err) {
      handleError(err, { context: "notifications.markAllRead" });
    }
  };

  const deleteNotification = async (id: string) => {
    // Update otimista: remove do estado local antes do round-trip e
    // restaura em caso de erro. Evita o refetch global que recarregava
    // toda a lista após cada exclusão.
    const snapshot = notifications;
    const wasUnread = !snapshot.find(n => n.id === id)?.read_at;
    setNotifications(prev => prev.filter(n => n.id !== id));
    if (wasUnread) setUnreadCount(c => Math.max(0, c - 1));
    try {
      const { error } = await supabase
        .from('in_app_notifications')
        .delete()
        .eq('id', id);
      if (error) throw error;
    } catch (error) {
      console.error("Erro ao deletar notificação:", error);
      setNotifications(snapshot);
      if (wasUnread) setUnreadCount(c => c + 1);
    }
  };

  const handleClear = () => {
    setHasNew(false);
    setPendingAlerts([]);
    stopAllSounds();
  };

  const dismissAlert = (id: string) => {
    setPendingAlerts(prev => {
      const next = prev.filter(a => a.id !== id);
      if (next.length === 0) {
        setHasNew(false);
        stopAllSounds();
      }
      return next;
    });
  };

  /**
   * Deriva a rota-alvo a partir da notificação:
   * - evaluation_requested → /chamados/:id/avaliar
   * - ticket_deleted → /chamados
   * - demais eventos de chamado → /chamados/:id
   */
  const resolveTarget = (n: { related_id?: string | null; type_id?: string | null; title?: string; content?: string } | null): string | null => {
    if (!n) return null;
    const key = `${n.type_id || ""} ${n.title || ""} ${n.content || ""}`.toLowerCase();
    if (key.includes("avalia")) return n.related_id ? `/chamados/${n.related_id}/avaliar` : "/chamados";
    if (key.includes("exclu") || key.includes("delet")) return "/chamados";
    if (n.related_id) return `/chamados/${n.related_id}`;
    return null;
  };

  const handleAlertClick = async (alert: AlertItem) => {
    const target = resolveTarget(alert);
    // Só marca como lida se o id parecer um UUID (evita alertas sintéticos como admin-ticket-*)
    if (alert.id && !alert.id.startsWith("admin-ticket-")) {
      try { await markAsRead(alert.id); } catch { /* ignore */ }
    }
    dismissAlert(alert.id);
    if (target) navigate(target);
  };


  const triggerTest = () => {
    setHasNew(true);
    playNotificationSound(undefined, true);
  };

  return (
    <div className="flex items-center gap-2">
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <div 
            className="relative group"
            onMouseEnter={() => {
              if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
              setIsOpen(true);
            }}
            onMouseLeave={() => {
              hoverTimeoutRef.current = setTimeout(() => {
                setIsOpen(false);
              }, 300);
            }}
          >

            <motion.div
              animate={(hasNew || unreadCount > 0) ? {
                rotate: [0, -25, 25, -25, 25, 0],
                scale: [1, 1.25, 1.25, 1.25, 1.25, 1]
              } : {}}
              transition={{
                duration: 0.4,
                repeat: (hasNew || unreadCount > 0) ? Infinity : 0,
                repeatDelay: 0.5
              }}
              onMouseEnter={() => {
                if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
                setIsOpen(true);
              }}
            >
              <HelpTooltip 
                elementKey="header-notificacoes"
                overrideData={{
                  title: "Notificações",
                  description: "Veja os alertas, chamados críticos e mensagens do sistema."
                }}
              >

              <Button
                variant="ghost"
                size="icon"
                className={`relative h-16 w-16 rounded-2xl transition-all ${hasNew || unreadCount > 0 ? 'bg-red-600 text-white shadow-[0_0_40px_rgba(220,38,38,1)] border-2 border-white' : 'bg-primary/5 hover:bg-primary/10'}`}
                aria-label="Central de alertas"
              >
                <Bell className={`h-9 w-9 ${(hasNew || unreadCount > 0) ? 'animate-pulse' : ''}`} />
                <AnimatePresence>
                  {(hasNew || unreadCount > 0) && (
                    <motion.span
                      initial={{ scale: 0 }}
                      animate={{ scale: 1.5 }}
                      exit={{ scale: 0 }}
                      className="absolute -top-1 -right-1 h-6 w-6 bg-white text-red-600 text-[11px] font-black flex items-center justify-center rounded-full border-2 border-red-600 shadow-lg"
                    >
                      {unreadCount > 0 ? unreadCount : '!'}
                    </motion.span>
                  )}
                </AnimatePresence>
              </Button>
              </HelpTooltip>
            </motion.div>



            
            {createPortal(
              <AnimatePresence>
                {(hasNew && pendingAlerts.length > 0) && (
                  <>
                    {/* Backdrop modal — bloqueia interação de fundo. */}
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[9998]"
                    />
                    {/* Container central com empilhamento e rolagem interna
                        quando há múltiplos alertas, evitando sobreposição. */}
                    <motion.div
                      role="alertdialog"
                      aria-modal="true"
                      aria-label={`${pendingAlerts.length} alertas pendentes`}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[9999] w-[min(92vw,560px)] max-h-[85vh] flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between text-white bg-black/40 backdrop-blur px-4 py-2 rounded-xl">
                        <span className="text-xs font-black uppercase tracking-widest">
                          {pendingAlerts.length} alerta{pendingAlerts.length > 1 ? "s" : ""} pendente{pendingAlerts.length > 1 ? "s" : ""}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-white hover:bg-white/20 text-[10px] font-black uppercase tracking-widest"
                          onClick={handleClear}
                        >
                          Ignorar todos
                        </Button>
                      </div>
                      <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                        {pendingAlerts.map((alert) => {
                          const target = resolveTarget(alert);
                          return (
                            <motion.div
                              key={alert.id}
                              layout
                              initial={{ opacity: 0, y: 20 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, x: 40 }}
                              onClick={() => handleAlertClick(alert)}
                              className="bg-destructive text-destructive-foreground p-5 rounded-2xl shadow-[0_0_40px_rgba(239,68,68,0.5)] flex items-center gap-4 cursor-pointer hover:scale-[1.02] transition-transform"
                              title="Clique para abrir"
                            >
                              <div className="bg-white p-2.5 rounded-xl shadow-inner shrink-0">
                                <Siren className="h-8 w-8 text-destructive animate-bounce" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <h4 className="font-black uppercase tracking-tighter text-lg leading-tight animate-flash-text">
                                  {alert.title || "ALERTA DO SISTEMA"}
                                </h4>
                                <p className="text-sm font-bold opacity-90 mt-1 line-clamp-2">
                                  {alert.content || "Nova notificação recebida"}
                                </p>
                                {target && (
                                  <p className="text-[11px] font-bold uppercase tracking-wider mt-1.5 opacity-80 underline">
                                    Clique aqui para abrir
                                  </p>
                                )}
                              </div>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="hover:bg-white/20 text-white font-black border border-white/30 shrink-0"
                                onClick={(e) => { e.stopPropagation(); dismissAlert(alert.id); }}
                                aria-label="Descartar alerta"
                              >
                                OK
                              </Button>
                            </motion.div>
                          );
                        })}
                      </div>
                    </motion.div>
                  </>
                )}

              </AnimatePresence>,
              document.body
            )}
          </div>
        </PopoverTrigger>
        <PopoverContent 
          className="w-[90vw] sm:w-[380px] glass-card border-none shadow-2xl p-0 overflow-hidden" 
          align="end"
          side="bottom"
          onMouseEnter={() => {
            if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
          }}
          onMouseLeave={() => {
            hoverTimeoutRef.current = setTimeout(() => {
              setIsOpen(false);
            }, 300);
          }}
        >

          <Tabs defaultValue="notifications" className="w-full">
            <div className="flex items-center justify-between px-6 pt-6 pb-2">
              <h3 className="font-black text-sm uppercase tracking-widest">Central de Alertas</h3>
              <TabsList className="bg-primary/5 p-1 rounded-xl h-9">
                <TabsTrigger value="notifications" className="text-[10px] font-bold h-7 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">
                  Mensagens
                </TabsTrigger>
                <TabsTrigger value="settings" className="text-[10px] font-bold h-7 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">
                  Configurações
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="notifications" className="m-0 focus-visible:outline-none">
              <div className="flex items-center justify-between px-6 pb-4 border-b border-primary/5">
                <span className="text-[10px] font-black opacity-50 uppercase tracking-widest">
                  {unreadCount} novas notificações
                </span>
                <span className="text-[9px] font-bold opacity-40 uppercase tracking-wider">
                  Clique em cada mensagem para ler
                </span>
              </div>

              <ScrollArea className="h-[400px]">
                {loading ? (
                  <div className="flex items-center justify-center h-40">
                    <Loader2 className="h-6 w-6 animate-spin text-primary opacity-20" />
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-60 opacity-20 p-10 text-center">
                    <Bell className="h-12 w-12 mb-4" />
                    <p className="text-xs font-black uppercase tracking-widest">Nenhuma mensagem</p>
                  </div>
                ) : (
                  <div className="divide-y divide-primary/5">
                    {notifications.filter((n: any) => !n.read_at).map((notification) => {
                      const isPulsing = pulsingId === notification.id;
                      return (
                        <div 
                          key={notification.id} 
                          onClick={() => {
                            // Marca como lida (atualiza o sino em tempo real) e abre o chamado vinculado.
                            // A notificação some da central porque a lista filtra somente as não lidas.
                            lastAlertedRef.current[notification.id] = Date.now();
                            stopAllSounds();
                            const relatedId = notification.related_id;
                            if (!notification.read_at) markAsRead(notification.id);
                            setIsOpen(false);
                            if (relatedId) {
                              navigate(`/tickets/${relatedId}`);
                            } else {
                              setDetail(notification);
                            }
                          }}


                          className={`p-6 transition-colors group relative cursor-pointer ${!notification.read_at ? 'bg-primary/5' : 'hover:bg-primary/5'} ${isPulsing ? 'ring-2 ring-destructive animate-pulse bg-destructive/10' : ''}`}
                        >

                          <div className="flex items-start gap-4">
                            <div className={`mt-1 h-2 w-2 rounded-full shrink-0 ${!notification.read_at ? 'bg-red-600 animate-pulse shadow-[0_0_10px_rgba(220,38,38,0.5)]' : 'bg-primary/20'}`} />
                            <div className="flex-1 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <h4 className={`text-xs font-black uppercase tracking-tight leading-none ${!notification.read_at ? 'text-foreground' : 'text-muted-foreground'}`}>
                                  {notification.title}
                                </h4>
                                <span className="text-[9px] font-bold text-muted-foreground opacity-50 whitespace-nowrap">
                                  {formatDistanceToNow(new Date(notification.created_at), { addSuffix: true, locale: ptBR })}
                                </span>
                              </div>
                              <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                                {notification.content}
                              </p>
                              <div className="pt-2 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                {!notification.read_at && (
                                  <Button 
                                    size="sm" 
                                    variant="ghost" 
                                    onClick={(e) => { e.stopPropagation(); markAsRead(notification.id); }}
                                    className="h-7 px-3 text-[9px] font-black uppercase tracking-widest hover:bg-primary/10"
                                  >
                                    <Check className="h-3 w-3 mr-1" /> Lido
                                  </Button>
                                )}
                                <Button 
                                  size="sm" 
                                  variant="ghost" 
                                  onClick={(e) => { e.stopPropagation(); deleteNotification(notification.id); }}
                                  className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </ScrollArea>
              
              <div className="p-4 bg-primary/5 border-t border-primary/5">
                <Button
                  variant="ghost"
                  className="w-full h-10 rounded-xl text-[11px] font-black uppercase tracking-widest text-white bg-orange-500 hover:bg-orange-600 hover:text-white shadow-[0_0_20px_rgba(249,115,22,0.6)] border-2 border-orange-300 animate-pulse"
                  onClick={() => navigate("/notificacoes")}
                >
                  Ver todas as atividades
                </Button>
              </div>

            </TabsContent>

            <TabsContent value="settings" className="m-0 focus-visible:outline-none p-6 space-y-6">
              <div className="space-y-6">
                <div className="flex items-center justify-between border-b border-primary/5 pb-4">
                  <h3 className="font-black text-[10px] uppercase tracking-widest flex items-center gap-2">
                    <Siren className="h-4 w-4" /> Alertas Críticos
                  </h3>
                  <Switch
                    checked={settings.enabled}
                    disabled={locked}
                    onCheckedChange={(checked) => updateSettings({ enabled: checked })}
                  />
                </div>

                {locked && (
                  <Alert className="bg-destructive/10 border-destructive/30 p-3 rounded-xl">
                    <Siren className="h-4 w-4 text-destructive" />
                    <p className="text-[10px] font-bold text-destructive leading-relaxed">
                      Os alertas críticos e a sirene são obrigatórios pela política do sistema e não podem ser desativados.
                    </p>
                  </Alert>
                )}

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label className="text-[10px] font-bold uppercase tracking-widest opacity-60">Tipo de Sirene</Label>
                    <Select
                      value={settings.soundType}
                      disabled={locked}
                      onValueChange={(val: any) => {
                        updateSettings({ soundType: val });
                        setTimeout(() => playNotificationSound(val), 100);
                      }}
                    >
                      <SelectTrigger className="bg-primary/5 border-transparent h-11 rounded-xl">
                        <SelectValue placeholder="Escolha o som" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="police" className="font-bold text-xs uppercase">🚨 Sirene Policial</SelectItem>
                        <SelectItem value="ambulance" className="font-bold text-xs uppercase">🚑 Emergência</SelectItem>
                        <SelectItem value="notification" className="font-bold text-xs uppercase">🔔 Sino Suave</SelectItem>
                        {!locked && (
                          <SelectItem value="none" className="font-bold text-xs uppercase">🔇 Mudo</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Label className="text-[10px] font-bold uppercase tracking-widest opacity-60">Intensidade do Alerta</Label>
                      <span className="text-[10px] font-black">{Math.round(settings.volume * 100)}%</span>
                    </div>
                    <div className="flex items-center gap-4">
                      {settings.volume === 0 ? <VolumeX className="h-4 w-4 opacity-40" /> : <Volume2 className="h-4 w-4 opacity-40" />}
                      <Slider
                        value={[settings.volume * 100]}
                        max={100}
                        min={locked ? 60 : 0}
                        step={1}
                        disabled={locked}
                        onValueChange={(vals) => updateSettings({ volume: vals[0] / 100 })}
                        className="flex-1"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-4 space-y-3">
                  <Button 
                    variant="outline" 
                    className="w-full h-12 rounded-xl font-black uppercase tracking-widest text-[10px] border-primary/20 hover:bg-primary/5"
                    onClick={triggerTest}
                  >
                    Simular Alerta de Novo Chamado
                  </Button>
                  
                  <Alert className="bg-primary/5 border-none p-4 rounded-2xl">
                    <Info className="h-4 w-4 text-primary" />
                    <p className="text-[9px] font-bold text-muted-foreground leading-relaxed">
                      As preferências de e-mail e notificações in-app podem ser alteradas na tela de <span className="text-primary cursor-pointer hover:underline" onClick={() => navigate("/settings")}>Configurações</span>.
                    </p>
                  </Alert>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </PopoverContent>
      </Popover>

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-xl font-black leading-tight">
              {detail?.title || "Notificação"}
            </DialogTitle>
            <DialogDescription className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
              {detail?.type_id ? `${detail.type_id} · ` : ""}
              {detail?.created_at
                ? format(new Date(detail.created_at), "dd/MM/yyyy 'às' HH:mm")
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="text-sm text-foreground leading-relaxed whitespace-pre-wrap py-2">
            {detail?.content || "Sem conteúdo adicional."}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDetail(null)}>
              Fechar
            </Button>
            {detail?.related_id && (
              <Button
                onClick={() => {
                  const id = detail.related_id;
                  setDetail(null);
                  setIsOpen(false);
                  navigate(`/chamados/${id}`);
                }}
              >
                Abrir chamado
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

