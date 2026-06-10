import React, { useState, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Save, Bell, Sparkles, Sliders, Star, Smile, AlertCircle } from "lucide-react";

export default function NotificationSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notifSettings, setNotifSettings] = useState({
    position: 'center',
    speed_factor: 1.0,
    theme_mode: 'system_palette'
  });
  const [welcomeSettings, setWelcomeSettings] = useState({
    title: 'Seja bem-vindo!',
    description: 'Estamos à disposição para ajudar no que for necessário.',
    icon_name: 'Sparkles',
    duration_ms: 5000,
    is_enabled: true
  });

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const [notifRes, welcomeRes] = await Promise.all([
          supabase.from('system_notification_settings').select('*').maybeSingle(),
          supabase.from('welcome_message_settings').select('*').maybeSingle()
        ]);

        if (notifRes.data) {
          setNotifSettings({
            position: notifRes.data.position || 'center',
            speed_factor: notifRes.data.speed_factor || 1.0,
            theme_mode: notifRes.data.theme_mode || 'system_palette'
          });
        }

        if (welcomeRes.data) {
          setWelcomeSettings({
            title: welcomeRes.data.title || 'Seja bem-vindo!',
            description: welcomeRes.data.description || '',
            icon_name: welcomeRes.data.icon_name || 'Sparkles',
            duration_ms: welcomeRes.data.duration_ms || 5000,
            is_enabled: welcomeRes.data.is_enabled ?? true
          });
        }
      } catch (error) {
        console.error("Error loading settings:", error);
        toast.error("Erro ao carregar configurações");
      } finally {
        setLoading(false);
      }
    };

    loadSettings();
  }, []);

  const handleSave = async () => {
    // Validações
    if (notifSettings.speed_factor < 0.5 || notifSettings.speed_factor > 2.0) {
      toast.error("O fator de velocidade deve estar entre 0.5 e 2.0");
      return;
    }

    if (welcomeSettings.duration_ms < 1000 || welcomeSettings.duration_ms > 30000) {
      toast.error("A duração da mensagem deve estar entre 1 e 30 segundos");
      return;
    }

    setSaving(true);
    try {
      const [notifRes, welcomeRes] = await Promise.all([
        supabase.from('system_notification_settings').upsert({
          id: (await supabase.from('system_notification_settings').select('id').maybeSingle()).data?.id || undefined,
          ...notifSettings,
          updated_at: new Date().toISOString()
        }),
        supabase.from('welcome_message_settings').upsert({
          id: (await supabase.from('welcome_message_settings').select('id').maybeSingle()).data?.id || undefined,
          ...welcomeSettings,
          updated_at: new Date().toISOString()
        })
      ]);

      if (notifRes.error) throw notifRes.error;
      if (welcomeRes.error) throw welcomeRes.error;

      toast.success("Configurações salvas com sucesso!");
    } catch (error: any) {
      console.error("Error saving settings:", error);
      toast.error("Erro ao salvar: " + error.message);
    } finally {
      setSaving(false);
    }
  };

  const [userViewInfo, setUserViewInfo] = useState<{ count: number, lastView?: string }>({ count: 0 });

  useEffect(() => {
    const fetchUserStats = async () => {
      const { data, count } = await supabase
        .from('profiles')
        .select('last_welcome_viewed_at', { count: 'exact' })
        .not('last_welcome_viewed_at', 'is', null)
        .order('last_welcome_viewed_at', { ascending: false });
      
      if (data && data.length > 0) {
        setUserViewInfo({
          count: count || 0,
          lastView: data[0].last_welcome_viewed_at
        });
      }
    };
    fetchUserStats();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="container max-w-4xl py-10 space-y-8 animate-in fade-in duration-500">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-black tracking-tight flex items-center gap-3">
            <Bell className="h-8 w-8 text-primary" />
            Notificações do Sistema
          </h1>
          <div className="flex items-center gap-4 mt-1">
            <p className="text-muted-foreground">Configure o comportamento visual das mensagens e alertas.</p>
            {userViewInfo.lastView && (
              <Badge variant="outline" className="text-[10px] uppercase tracking-widest bg-primary/5">
                Visto por {userViewInfo.count} usuários • Último: {new Date(userViewInfo.lastView).toLocaleDateString()}
              </Badge>
            )}
          </div>
        </div>
        <Button onClick={handleSave} disabled={saving} className="gap-2">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Salvar Alterações
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sliders className="h-5 w-5 text-primary" />
              Comportamento Visual
            </CardTitle>
            <CardDescription>Ajuste posição e velocidade das notificações.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Posição na Tela</Label>
              <Select 
                value={notifSettings.position} 
                onValueChange={(v) => setNotifSettings({...notifSettings, position: v})}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a posição" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="center">Centro</SelectItem>
                  <SelectItem value="top">Topo</SelectItem>
                  <SelectItem value="bottom">Rodapé</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="flex justify-between">
                Fator de Velocidade (0.5 lento - 2.0 rápido)
                { (notifSettings.speed_factor < 0.5 || notifSettings.speed_factor > 2.0) && (
                  <span className="text-xs text-destructive flex items-center gap-1">
                    <AlertCircle size={12} /> Inválido
                  </span>
                )}
              </Label>
              <Input 
                type="number" 
                step="0.1" 
                min="0.5" 
                max="2.0"
                value={notifSettings.speed_factor}
                onChange={(e) => setNotifSettings({...notifSettings, speed_factor: parseFloat(e.target.value)})}
                className={notifSettings.speed_factor < 0.5 || notifSettings.speed_factor > 2.0 ? "border-destructive" : ""}
              />
            </div>
            <div className="space-y-2">
              <Label>Tema de Cores</Label>
              <Select 
                value={notifSettings.theme_mode} 
                onValueChange={(v) => setNotifSettings({...notifSettings, theme_mode: v})}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o tema" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="system_palette">Paleta do Sistema</SelectItem>
                  <SelectItem value="high_contrast">Alto Contraste</SelectItem>
                  <SelectItem value="glassmorphism">Glassmorphism</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card className="glass-card md:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              Pré-visualização e Boas-vindas
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Ícone</Label>
              <Select value={welcomeSettings.icon_name} onValueChange={(v) => setWelcomeSettings({...welcomeSettings, icon_name: v})}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Sparkles">Sparkles</SelectItem>
                  <SelectItem value="Bell">Sino</SelectItem>
                  <SelectItem value="Star">Estrela</SelectItem>
                  <SelectItem value="Smile">Sorriso</SelectItem>
                  <SelectItem value="Info">Informação</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label>Ativar Mensagem</Label>
                  <Switch 
                    checked={welcomeSettings.is_enabled}
                    onCheckedChange={(v) => setWelcomeSettings({...welcomeSettings, is_enabled: v})}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Título</Label>
                  <Input 
                    value={welcomeSettings.title}
                    onChange={(e) => setWelcomeSettings({...welcomeSettings, title: e.target.value})}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Descrição</Label>
                  <Input 
                    value={welcomeSettings.description}
                    onChange={(e) => setWelcomeSettings({...welcomeSettings, description: e.target.value})}
                  />
                </div>
                <div className="space-y-2">
                  <Label className="flex justify-between">
                    Duração (ms)
                    { (welcomeSettings.duration_ms < 1000 || welcomeSettings.duration_ms > 30000) && (
                      <span className="text-xs text-destructive flex items-center gap-1">
                        <AlertCircle size={12} /> Inválido (1s - 30s)
                      </span>
                    )}
                  </Label>
                  <Input 
                    type="number"
                    step="500"
                    value={welcomeSettings.duration_ms}
                    onChange={(e) => setWelcomeSettings({...welcomeSettings, duration_ms: parseInt(e.target.value)})}
                    className={welcomeSettings.duration_ms < 1000 || welcomeSettings.duration_ms > 30000 ? "border-destructive" : ""}
                  />
                </div>
              </div>

              <div className="space-y-4 border-l pl-6">
                <Label>Pré-visualização ao Vivo</Label>
                <div className="p-4 rounded-lg bg-background border flex items-center gap-4 animate-in fade-in zoom-in" style={{
                  justifyContent: notifSettings.position === 'center' ? 'center' : notifSettings.position === 'top' ? 'flex-start' : 'flex-end',
                  animationDuration: `${1 / notifSettings.speed_factor}s`
                }}>
                  <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary">
                    {welcomeSettings.icon_name === 'Sparkles' && <Sparkles size={20} />}
                    {welcomeSettings.icon_name === 'Bell' && <Bell size={20} />}
                    {welcomeSettings.icon_name === 'Star' && <Star size={20} />}
                    {welcomeSettings.icon_name === 'Smile' && <Smile size={20} />}
                    {welcomeSettings.icon_name === 'Info' && <Bell size={20} />}
                  </div>
                  <div>
                    <p className="font-bold">{welcomeSettings.title}</p>
                    <p className="text-sm opacity-80">{welcomeSettings.description}</p>
                  </div>
                </div>
                
                <Button className="w-full mt-4" variant="outline" onClick={() => {
                  import("@/lib/system-messages").then(({ showSystemMessage }) => {
                    showSystemMessage({
                      title: welcomeSettings.title,
                      description: welcomeSettings.description,
                      type: 'info',
                      animation: 'zoom'
                    });
                  });
                }}>Testar Notificação Real</Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
