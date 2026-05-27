import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrentUser } from "@/hooks/use-current-user";
import { User, Bell, Shield, Palette, Volume2, VolumeX, Play } from "lucide-react";
import { useNotificationSystem } from "@/hooks/use-notification-system";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const { user } = useCurrentUser();
  const { settings, updateSettings, playNotificationSound } = useNotificationSystem();
  
  if (!settings) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Configurações</h1>
        <p className="text-muted-foreground">
          Gerencie as preferências da sua conta e do sistema.
        </p>
      </div>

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

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-primary" />
              <CardTitle>Notificações e Sons</CardTitle>
            </div>
            <CardDescription>
              Configure os alertas sonoros do sistema.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label>Alertas Ativados</Label>
                <p className="text-xs text-muted-foreground">Ativar ou desativar sons de notificação.</p>
              </div>
              <Switch 
                checked={settings.enabled} 
                onCheckedChange={(checked) => updateSettings({ enabled: checked })} 
              />
            </div>

            <div className="space-y-2">
              <Label>Tipo de Som</Label>
              <Select 
                value={settings.soundType} 
                onValueChange={(val: any) => updateSettings({ soundType: val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Escolha o som" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="police">🚨 Polícia (Alta Prioridade)</SelectItem>
                  <SelectItem value="ambulance">🚑 Ambulância (Urgente)</SelectItem>
                  <SelectItem value="notification">🔔 Sino Padrão</SelectItem>
                  <SelectItem value="none">🔇 Silencioso</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Label>Volume</Label>
                <span className="text-xs font-bold">{Math.round(settings.volume * 100)}%</span>
              </div>
              <div className="flex items-center gap-4">
                {settings.volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                <Slider 
                  value={[settings.volume * 100]} 
                  max={100} 
                  step={1} 
                  onValueChange={(vals) => updateSettings({ volume: vals[0] / 100 })}
                  className="flex-1"
                />
              </div>
            </div>

            <Button 
              variant="outline" 
              className="w-full"
              onClick={() => playNotificationSound()}
            >
              <Play className="mr-2 h-4 w-4" /> Testar Som Selecionado
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Palette className="h-5 w-5 text-primary" />
              <CardTitle>Aparência</CardTitle>
            </div>
            <CardDescription>
              Personalize como o sistema aparece para você.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground italic">
              Opções de tema e layout em breve.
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
          <CardContent>
            <p className="text-sm text-muted-foreground italic">
              Alteração de senha e MFA em breve.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
