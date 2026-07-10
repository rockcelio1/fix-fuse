import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrentUser } from "@/hooks/use-current-user";
import { User, Bell, Shield, Palette, Volume2, VolumeX, Play, LogOut, Key, Mail, Monitor, Loader2, CheckCircle2, AlertCircle, MessageSquare } from "lucide-react";
import { useNotificationSystem } from "@/hooks/use-notification-system";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { BrandingSettingsCard } from "@/components/admin/BrandingSettingsCard";
import { AIPromptCard } from "@/components/admin/AIPromptCard";
import { UsersAdminSection } from "@/components/admin/UsersAdminSection";
import { AlertIntervalsCard } from "@/components/admin/AlertIntervalsCard";
import { NewBadge } from "@/components/NewBadge";
import { useFeatureRelease } from "@/hooks/use-feature-releases";
import { PrefilledProfileCard } from "@/components/profile/PrefilledProfileCard";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { SystemMessageAdmin } from "@/components/admin/SystemMessageAdmin";
import { SettingsAdminSubnav } from "@/components/admin/SettingsAdminSubnav";


export default function SettingsPage() {
  const { user, role, refresh: refreshCurrentUser } = useCurrentUser();
  const { settings, updateSettings, playNotificationSound, locked: notificationLocked, soundEnabled, setSoundEnabled } = useNotificationSystem();
  const isAdministrator = role === 'administrador';
  const navigate = useNavigate();
  const brandingRelease = useFeatureRelease("settings.branding");
  const usersRelease = useFeatureRelease("settings.users");
  const [preferences, setPreferences] = useState<any[]>([]);
  const [loadingPrefs, setLoadingPrefs] = useState(true);
  const [testStatus, setTestStatus] = useState<{ kind: 'ok' | 'error'; message: string } | null>(null);
  const [passwordChanged, setPasswordChanged] = useState(false);
  const [resetCooldown, setResetCooldown] = useState(0);
  const [sendingReset, setSendingReset] = useState(false);

  // Cooldown tick (rate limit do botão de envio de link de redefinição).
  useEffect(() => {
    if (resetCooldown <= 0) return;
    const t = setInterval(() => setResetCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [resetCooldown]);

  // Restaura cooldown a partir do localStorage para evitar burlar com refresh.
  useEffect(() => {
    if (!user?.id) return;
    const key = `pwdResetLast:${user.id}`;
    const last = Number(localStorage.getItem(key) || 0);
    const elapsed = Math.floor((Date.now() - last) / 1000);
    const remaining = 60 - elapsed;
    if (remaining > 0) setResetCooldown(remaining);
  }, [user?.id]);

  const friendlyResetError = (msg?: string) => {
    const m = (msg || "").toLowerCase();
    if (m.includes("rate") || m.includes("too many") || m.includes("limit"))
      return "Muitas solicitações em pouco tempo. Aguarde alguns minutos e tente novamente.";
    if (m.includes("network") || m.includes("fetch"))
      return "Falha de conexão. Verifique sua internet e tente novamente.";
    if (m.includes("invalid") || m.includes("not found"))
      return "Não foi possível localizar o email. Confira o endereço e tente novamente.";
    return "Não foi possível enviar o link agora. Tente novamente em instantes.";
  };

  const handleSendResetLink = async () => {
    if (!user?.email || !user?.id) {
      toast.error("Email do usuário não disponível.");
      return;
    }
    if (resetCooldown > 0) {
      toast.error(`Aguarde ${resetCooldown}s antes de solicitar novamente.`);
      return;
    }
    setSendingReset(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) {
        toast.error(friendlyResetError(error.message));
        return;
      }
      // Registro de auditoria (data, usuário afetado, quem iniciou).
      try {
        await supabase.from("user_audit_logs").insert({
          user_id: user.id,
          action: "password_reset_requested",
          description: `Solicitação de link de troca de senha enviada para ${user.email}`,
          created_by: user.id,
        });
      } catch (auditErr) {
        console.warn("Falha ao registrar auditoria de reset de senha:", auditErr);
      }
      localStorage.setItem(`pwdResetLast:${user.id}`, String(Date.now()));
      setResetCooldown(60);
      toast.success("Link de redefinição enviado. Verifique seu email (inclusive spam).");
    } catch (err: any) {
      toast.error(friendlyResetError(err?.message));
    } finally {
      setSendingReset(false);
    }
  };

  // Tocar o som de teste e devolver feedback visual (sucesso ou erro de permissão do navegador).
  const handlePlayTest = async () => {
    setTestStatus(null);
    try {
      // Garante o desbloqueio do AudioContext em navegadores que exigem gesto do usuário.
      const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (AC) {
        const ctx = new AC();
        if (ctx.state === 'suspended') await ctx.resume();
        ctx.close?.();
      }
      playNotificationSound(settings.soundType, false);
      setTestStatus({ kind: 'ok', message: 'Som disparado com sucesso.' });
    } catch (err: any) {
      console.error('Erro ao tocar som de teste:', err);
      setTestStatus({
        kind: 'error',
        message: 'Não foi possível reproduzir o som. Verifique as permissões de áudio do navegador.',
      });
    }
    setTimeout(() => setTestStatus(null), 4000);
  };

  useEffect(() => {
    if (user?.id) {
      fetchPreferences();
    }
  }, [user?.id]);

  const fetchPreferences = async () => {
    if (!user?.id) return;
    setLoadingPrefs(true);
    try {
      const { data, error } = await supabase
        .from('user_notification_preferences')
        .select('*, notification_types(name, description)')
        .eq('user_id', user.id);

      if (error) throw error;
      setPreferences(data || []);
    } catch (error: any) {
      console.error("Erro ao carregar preferências:", error);
    } finally {
      setLoadingPrefs(false);
    }
  };

  const togglePreference = async (prefId: string, field: 'email_enabled' | 'in_app_enabled', value: boolean) => {
    try {
      const updateData: any = {};
      updateData[field] = value;
      
      const { error } = await supabase
        .from('user_notification_preferences')
        .update(updateData)
        .eq('id', prefId);

      if (error) throw error;
      
      setPreferences(prev => prev.map(p => p.id === prefId ? { ...p, [field]: value } : p));
      toast.success("Preferência atualizada!");
    } catch (error: any) {
      toast.error("Erro ao atualizar preferência.");
    }
  };
  
  if (!settings) return null;

  const isAdmin = role === 'administrador';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Configurações</h1>
        <p className="text-muted-foreground">
          Gerencie as preferências da sua conta e do sistema.
        </p>
      </div>

      {isAdministrator && <SettingsAdminSubnav />}

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <User className="h-5 w-5 text-primary" />
              <CardTitle>Perfil</CardTitle>
            </div>
            <CardDescription>
              Suas informações pessoais e de contato.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-1">
              <span className="text-sm font-medium text-muted-foreground">Nome:</span>
              <span className="text-sm">{user?.full_name || "Não informado"}</span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              <span className="text-sm font-medium text-muted-foreground">E-mail:</span>
              <span className="text-sm">{user?.email}</span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              <span className="text-sm font-medium text-muted-foreground">Cargo:</span>
              <span className="text-sm capitalize">{user?.job_title || "Solicitante"}</span>
            </div>
          </CardContent>
        </Card>

        <div className="md:col-span-2 space-y-6">
          <ErrorBoundary><PrefilledProfileCard /></ErrorBoundary>
          
          {isAdmin && (
            <div className="relative">
              <ErrorBoundary><AIPromptCard /></ErrorBoundary>
            </div>
          )}
        </div>


        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-primary" />
              <CardTitle>Notificações e Sons</CardTitle>
            </div>
            <CardDescription className="flex items-center justify-between">
              <span>Configure os alertas sonoros do sistema.</span>
              <Button variant="link" size="sm" className="h-auto p-0" onClick={() => navigate("/configuracoes/sons-notificacao")}>
                Preferências por evento →
              </Button>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {notificationLocked && (
              <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs font-semibold text-amber-700 dark:text-amber-400">
                ⚠️ O tipo de som e o volume mínimo da sirene são definidos pelo administrador. Você ainda pode silenciar completamente os alertas do chamado abaixo.
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <Label>Som de Notificação do Chamado</Label>
                <p className="text-xs text-muted-foreground">
                  Reproduzir alerta sonoro quando chegar uma notificação (abertura, andamento, fechamento ou comentário) em tempo real.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handlePlayTest}
                  title="Tocar som de teste"
                >
                  <Play className="h-4 w-4 mr-1" /> Tocar teste
                </Button>
                <Switch
                  checked={soundEnabled}
                  onCheckedChange={(checked) => {
                    setSoundEnabled(checked);
                    if (checked) setTimeout(() => playNotificationSound(settings.soundType, false), 200);
                  }}
                />
              </div>
            </div>
            {testStatus && (
              <div
                role="status"
                aria-live="polite"
                className={
                  testStatus.kind === 'ok'
                    ? 'flex items-center gap-2 rounded-md border border-green-500/30 bg-green-500/10 px-3 py-2 text-xs font-semibold text-green-700 dark:text-green-400'
                    : 'flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive'
                }
              >
                {testStatus.kind === 'ok' ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <AlertCircle className="h-4 w-4" />
                )}
                {testStatus.message}
              </div>
            )}

            <div className="space-y-2">
              <Label>Tipo de Som</Label>
              <Select
                value={settings.soundType}
                disabled={notificationLocked}
                onValueChange={(val: any) => updateSettings({ soundType: val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Escolha o som" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="police">🚨 Polícia (Alta Prioridade)</SelectItem>
                  <SelectItem value="ambulance">🚑 Ambulância (Urgente)</SelectItem>
                  <SelectItem value="notification">🔔 Sino Padrão</SelectItem>
                  {!notificationLocked && (
                    <SelectItem value="none">🔇 Silencioso</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Label>Volume</Label>
                <span className="text-xs font-bold">{Math.round((settings.volume ?? 0.8) * 100)}%</span>
              </div>
              <div className="flex items-center gap-4">
                {(settings.volume ?? 0) === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                <Slider
                  value={[Math.round((settings.volume ?? 0.8) * 100)]}
                  max={100}
                  min={notificationLocked ? 60 : 0}
                  step={1}
                  disabled={notificationLocked}
                  onValueChange={(vals) => updateSettings({ volume: (vals[0] ?? 80) / 100 })}
                  className="flex-1"
                />
              </div>
            </div>

            <div className="pt-4 border-t space-y-4">
              <div className="flex flex-col gap-2">
                <Label className="text-xs font-bold uppercase opacity-60">Status de Notificações</Label>
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-primary/5 p-3 rounded-lg border border-primary/10">
                    <p className="text-[10px] font-bold uppercase opacity-50">Visualizadas</p>
                    <p className="text-xs font-black">{user?.last_notification_seen_at ? format(new Date(user.last_notification_seen_at), "HH:mm:ss") : "Nunca"}</p>
                  </div>
                  <div className="bg-primary/5 p-3 rounded-lg border border-primary/10">
                    <p className="text-[10px] font-bold uppercase opacity-50">Último Som</p>
                    <p className="text-xs font-black">{user?.last_notification_sound_at ? format(new Date(user.last_notification_sound_at), "HH:mm:ss") : "Nunca"}</p>
                  </div>
                </div>
              </div>

              <Button
                variant="outline"
                className="w-full"
                onClick={() => playNotificationSound()}
              >
                <Play className="mr-2 h-4 w-4" /> Testar Som Selecionado
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Mail className="h-5 w-5 text-primary" />
              <CardTitle>Preferências de Notificação</CardTitle>
            </div>
            <CardDescription>
              Escolha quais eventos você deseja receber via e-mail ou diretamente no sistema.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {loadingPrefs ? (
              <div className="py-10 text-center">
                <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary opacity-50" />
                <p className="text-xs text-muted-foreground mt-2 uppercase font-black">Carregando preferências...</p>
              </div>
            ) : preferences.length === 0 ? (
              <p className="text-sm text-muted-foreground italic">Nenhuma preferência configurada.</p>
            ) : (
              preferences.map((pref) => (
                <div key={pref.id} className="flex flex-col md:flex-row md:items-center justify-between py-4 border-b last:border-0 gap-4">
                  <div className="space-y-0.5">
                    <Label className="text-sm font-bold">{pref.notification_types?.name || pref.notification_type_id}</Label>
                    <p className="text-xs text-muted-foreground">{pref.notification_types?.description}</p>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="flex items-center gap-2">
                      <Mail className="h-3 w-3 text-muted-foreground" />
                      <Label className="text-[10px] uppercase font-black opacity-60">E-mail</Label>
                      <Switch
                        checked={pref.email_enabled}
                        disabled={!isAdministrator}
                        onCheckedChange={(val) => togglePreference(pref.id, 'email_enabled', val)}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Monitor className="h-3 w-3 text-muted-foreground" />
                      <Label className="text-[10px] uppercase font-black opacity-60">In-app</Label>
                      <Switch
                        checked={pref.in_app_enabled}
                        disabled={!isAdministrator}
                        onCheckedChange={(val) => togglePreference(pref.id, 'in_app_enabled', val)}
                      />
                    </div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {isAdministrator && (
          <div className="md:col-span-2">
            <ErrorBoundary><AlertIntervalsCard /></ErrorBoundary>
          </div>
        )}


        {isAdmin && (
          <div className="md:col-span-2">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-5 w-5 text-primary" />
                  <CardTitle>Comunicação e Animações</CardTitle>
                </div>
                <CardDescription>
                  Personalize as animações das mensagens do sistema para todos os usuários.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <SystemMessageAdmin />
              </CardContent>
            </Card>
          </div>
        )}

        {isAdmin && (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Key className="h-5 w-5 text-primary" />
                <CardTitle>Autenticação</CardTitle>
              </div>
              <CardDescription>
                Configurações de login corporativo e SSO.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between p-3 bg-primary/5 rounded-lg border border-primary/10">
                <div className="space-y-0.5">
                  <p className="text-sm font-bold">Microsoft Entra ID (SAML)</p>
                  <p className="text-xs text-muted-foreground">Logon único para facom.com.br</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => navigate("/admin?tab=sso")}>
                  Configurar
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {isAdmin && (
          <div className="md:col-span-2 relative">
            <div className="absolute -top-2 left-3 z-10">
              <NewBadge releasedAt={brandingRelease?.released_at} ttlHours={brandingRelease?.ttl_hours ?? 12} />
            </div>
            <ErrorBoundary><BrandingSettingsCard /></ErrorBoundary>
          </div>
        )}

        {isAdmin && (
          <div className="md:col-span-2 relative">
            <div className="absolute -top-2 left-3 z-10">
              <NewBadge releasedAt={usersRelease?.released_at} ttlHours={usersRelease?.ttl_hours ?? 12} />
            </div>
            <ErrorBoundary><UsersAdminSection /></ErrorBoundary>
          </div>
        )}







        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Palette className="h-5 w-5 text-primary" />
              <CardTitle>Aparência e Auxílio</CardTitle>
            </div>
            <CardDescription>
              Personalize como o sistema se comporta para você.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label>Explicativos (Pop-ups)</Label>
                <p className="text-xs text-muted-foreground">Exibir dicas de 15 segundos ao passar o mouse em menus e botões.</p>
              </div>
              <Switch
                checked={user?.show_help_tooltips ?? true}
                onCheckedChange={async (checked) => {
                  try {
                    const { error } = await supabase
                      .from('profiles')
                      .update({ show_help_tooltips: checked })
                      .eq('id', user?.id || '');
                    if (error) throw error;
                    await refreshCurrentUser();
                    toast.success(checked ? "Explicações ativadas!" : "Explicações desativadas.");
                  } catch (error) {
                    toast.error("Erro ao salvar preferência.");
                  }
                }}
              />

            </div>
            <p className="text-sm text-muted-foreground italic border-t pt-4">
              Mais opções de tema em breve.
            </p>
          </CardContent>
        </Card>


        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              <CardTitle>Segurança</CardTitle>
            </div>
            <CardDescription>
              Proteja sua conta e altere sua senha.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="new-password">Nova Senha</Label>
                <div className="flex gap-2">
                  <Input 
                    id="new-password" 
                    type="password" 
                    placeholder="Sua nova senha segura"
                    className="flex-1"
                    onChange={(e) => {
                      const val = e.target.value;
                      const hasMinLength = val.length >= 6;
                      const hasUpper = /[A-Z]/.test(val);
                      const hasNumber = /[0-9]/.test(val);
                      const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(val);
                      
                      const updateCriterion = (id: string, met: boolean) => {
                        const el = document.getElementById(id);
                        if (el) {
                          el.className = `text-[10px] font-bold flex items-center gap-1 transition-all duration-300 ${met ? 'text-green-500 scale-105' : 'text-muted-foreground opacity-50'}`;
                        }
                      };

                      updateCriterion('crit-length', hasMinLength);
                      updateCriterion('crit-upper', hasUpper);
                      updateCriterion('crit-number', hasNumber);
                      updateCriterion('crit-special', hasSpecial);
                    }}
                  />
                  <Button 
                    size="sm"
                    onClick={async () => {
                      const input = document.getElementById('new-password') as HTMLInputElement;
                      const newPassword = input?.value;
                      
                      const hasMinLength = (newPassword?.length || 0) >= 6;
                      const hasUpper = /[A-Z]/.test(newPassword || '');
                      const hasNumber = /[0-9]/.test(newPassword || '');
                      const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(newPassword || '');

                      if (!hasMinLength || !hasUpper || !hasNumber || !hasSpecial) {
                        toast.error("A senha não atende a todos os critérios de segurança.");
                        return;
                      }

                      const { error } = await supabase.auth.updateUser({ password: newPassword });
                      if (error) {
                        setPasswordChanged(false);
                        toast.error(error.message);
                      } else {
                        toast.success("Senha alterada com sucesso!");
                        // Auditoria da redefinição efetiva de senha.
                        if (user?.id) {
                          supabase.from("user_audit_logs").insert({
                            user_id: user.id,
                            action: "password_changed",
                            description: "Senha alterada pelo próprio usuário nas configurações",
                            created_by: user.id,
                          }).then(({ error: aerr }) => {
                            if (aerr) console.warn("Falha ao registrar auditoria:", aerr);
                          });
                        }
                        input.value = "";
                        ['crit-length', 'crit-upper', 'crit-number', 'crit-special'].forEach(id => {
                          const el = document.getElementById(id);
                          if (el) el.className = 'text-[10px] font-bold flex items-center gap-1 text-muted-foreground opacity-50';
                        });
                        setPasswordChanged(true);
                        // Mantém o indicador visível por 6s para confirmação ao usuário do sistema.
                        setTimeout(() => setPasswordChanged(false), 6000);
                      }
                    }}
                  >
                    Alterar
                  </Button>
                </div>
                {passwordChanged && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex items-center gap-2 rounded-md border border-green-500/40 bg-green-500/10 px-3 py-2 text-sm font-bold text-green-600 dark:text-green-400 animate-in fade-in slide-in-from-top-1"
                  >
                    <CheckCircle2 className="h-5 w-5" />
                    Senha OK — sua senha foi alterada com sucesso!
                  </div>
                )}
              </div>

              {/* 🔐 Autoatendimento: enviar email com link de redefinição para o próprio usuário. */}
              <div className="flex flex-col gap-2 rounded-lg border border-border/50 bg-muted/20 p-3">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Mail className="h-4 w-4" /> Enviar link de redefinição por email
                </div>
                <p className="text-xs text-muted-foreground">
                  Preferindo redefinir sua senha por email? Enviaremos um link seguro para{" "}
                  <strong>{user?.email}</strong>.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="self-start"
                  disabled={sendingReset || resetCooldown > 0}
                  onClick={handleSendResetLink}
                >
                  {sendingReset ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Mail className="mr-2 h-4 w-4" />
                  )}
                  {resetCooldown > 0
                    ? `Aguarde ${resetCooldown}s para reenviar`
                    : sendingReset
                    ? "Enviando..."
                    : "Enviar link de troca de senha"}
                </Button>
              </div>



              <div className="grid grid-cols-2 gap-2 p-3 bg-muted/30 rounded-lg border border-border/50 shadow-inner">
                <div id="crit-length" className="text-[10px] font-bold flex items-center gap-1 text-muted-foreground opacity-50 transition-all">
                  <Shield className="h-3 w-3" /> Mínimo 6 caracteres
                </div>
                <div id="crit-upper" className="text-[10px] font-bold flex items-center gap-1 text-muted-foreground opacity-50 transition-all">
                  <Shield className="h-3 w-3" /> Uma letra maiúscula
                </div>
                <div id="crit-number" className="text-[10px] font-bold flex items-center gap-1 text-muted-foreground opacity-50 transition-all">
                  <Shield className="h-3 w-3" /> Pelo menos um número
                </div>
                <div id="crit-special" className="text-[10px] font-bold flex items-center gap-1 text-muted-foreground opacity-50 transition-all">
                  <Shield className="h-3 w-3" /> Um caractere especial
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

      </div>
    </div>
  );
}
