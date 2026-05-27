import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Bot, Save, Sparkles, Brain, CheckCircle2, Trash2, Edit, ThumbsUp, Loader2 } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { motion, AnimatePresence } from "framer-motion";

export const Route = createFileRoute("/admin/ai")({
  component: AISettingsPage,
});

function AISettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveProgress, setSaveProgress] = useState(0);
  const [showSuccess, setShowSuccess] = useState(false);
  const [isEditingPrompt, setIsEditingPrompt] = useState(false);
  const [settings, setSettings] = useState<any>({
    active_provider: "openai",
    openai_api_key: "",
    openai_model: "gpt-4o",
    gemini_api_key: "",
    gemini_model: "gemini-1.5-pro",
    system_prompt: "",
    beep_sound: "/sounds/notification.mp3",
    beep_enabled: true
  });

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      const { data, error } = await supabase.from("ai_settings").select("*").maybeSingle();
      if (error) throw error;
      if (data) {
        setSettings(data);
      }
    } catch (error: any) {
      toast.error("Erro ao carregar configurações: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveProgress(0);
    setShowSuccess(false);

    // Simulate progress
    const interval = setInterval(() => {
      setSaveProgress(prev => {
        if (prev >= 100) {
          clearInterval(interval);
          return 100;
        }
        return prev + 10;
      });
    }, 100);

    try {
      const { error } = await supabase.from("ai_settings").upsert({
        ...settings,
        updated_at: new Date().toISOString()
      });
      
      clearInterval(interval);
      setSaveProgress(100);
      
      if (error) throw error;
      
      setTimeout(() => {
        setSaving(false);
        setShowSuccess(true);
        setIsEditingPrompt(false);
        setTimeout(() => setShowSuccess(false), 3000);
      }, 500);

    } catch (error: any) {
      clearInterval(interval);
      setSaving(false);
      toast.error("Erro ao salvar: " + error.message);
    }
  };

  const handleDeletePrompt = async () => {
    try {
      const { error } = await supabase.from("ai_settings").upsert({
        ...settings,
        system_prompt: "",
        updated_at: new Date().toISOString()
      });
      if (error) throw error;
      setSettings({ ...settings, system_prompt: "" });
      toast.success("Prompt excluído com sucesso.");
    } catch (error: any) {
      toast.error("Erro ao excluir prompt: " + error.message);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[400px] w-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Configuração de IA & Notificações</h1>
          <p className="text-muted-foreground">Gerencie os provedores de IA, modelos e sons de notificação do sistema.</p>
        </div>
        <Button onClick={handleSave} disabled={saving}>
          <Save className="mr-2 h-4 w-4" /> {saving ? "Salvando..." : "Salvar Configurações"}
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* OpenAI Card */}
        <Card className={`relative overflow-hidden transition-all border-2 ${settings.active_provider === 'openai' ? 'border-green-500 shadow-md bg-green-50/10' : 'border-transparent'}`}>
          {settings.active_provider === 'openai' && (
            <div className="absolute top-0 right-0 bg-green-500 text-white px-3 py-1 text-xs font-bold flex items-center gap-1 rounded-bl-lg">
              <CheckCircle2 className="w-3 h-3" /> ATIVO
            </div>
          )}
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-100 rounded-lg dark:bg-blue-900/30 text-blue-600 dark:text-blue-400">
                <Sparkles className="w-6 h-6" />
              </div>
              <div>
                <CardTitle>OpenAI</CardTitle>
                <CardDescription>Configure o acesso ao GPT-4 e outros modelos.</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Chave de API OpenAI</Label>
              <Input 
                type="password" 
                value={settings.openai_api_key || ""} 
                placeholder="sk-..." 
                onChange={e => setSettings({...settings, openai_api_key: e.target.value})}
              />
            </div>
            <div className="space-y-2">
              <Label>Versão/Modelo</Label>
              <Select 
                value={settings.openai_model} 
                onValueChange={v => setSettings({...settings, openai_model: v})}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o modelo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="gpt-4o">GPT-4o (Recomendado)</SelectItem>
                  <SelectItem value="gpt-4o-mini">GPT-4o Mini</SelectItem>
                  <SelectItem value="gpt-4-turbo">GPT-4 Turbo</SelectItem>
                  <SelectItem value="gpt-3.5-turbo">GPT-3.5 Turbo</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="pt-2">
              <Button 
                variant={settings.active_provider === 'openai' ? "default" : "outline"} 
                className={`w-full ${settings.active_provider === 'openai' ? 'bg-green-600 hover:bg-green-700' : ''}`}
                onClick={() => setSettings({...settings, active_provider: 'openai'})}
              >
                {settings.active_provider === 'openai' ? "Habilitado" : "Habilitar OpenAI"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Gemini Card */}
        <Card className={`relative overflow-hidden transition-all border-2 ${settings.active_provider === 'gemini' ? 'border-green-500 shadow-md bg-green-50/10' : 'border-transparent'}`}>
          {settings.active_provider === 'gemini' && (
            <div className="absolute top-0 right-0 bg-green-500 text-white px-3 py-1 text-xs font-bold flex items-center gap-1 rounded-bl-lg">
              <CheckCircle2 className="w-3 h-3" /> ATIVO
            </div>
          )}
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="p-2 bg-purple-100 rounded-lg dark:bg-purple-900/30 text-purple-600 dark:text-purple-400">
                <Brain className="w-6 h-6" />
              </div>
              <div>
                <CardTitle>Google Gemini</CardTitle>
                <CardDescription>Configure o acesso ao Gemini 1.5 e outros modelos.</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Chave de API Gemini</Label>
              <Input 
                type="password" 
                value={settings.gemini_api_key || ""} 
                placeholder="AIza..." 
                onChange={e => setSettings({...settings, gemini_api_key: e.target.value})}
              />
            </div>
            <div className="space-y-2">
              <Label>Versão/Modelo</Label>
              <Select 
                value={settings.gemini_model} 
                onValueChange={v => setSettings({...settings, gemini_model: v})}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o modelo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="gemini-1.5-pro">Gemini 1.5 Pro (Recomendado)</SelectItem>
                  <SelectItem value="gemini-1.5-flash">Gemini 1.5 Flash (Rápido)</SelectItem>
                  <SelectItem value="gemini-1.0-pro">Gemini 1.0 Pro</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="pt-2">
              <Button 
                variant={settings.active_provider === 'gemini' ? "default" : "outline"} 
                className={`w-full ${settings.active_provider === 'gemini' ? 'bg-green-600 hover:bg-green-700' : ''}`}
                onClick={() => setSettings({...settings, active_provider: 'gemini'})}
              >
                {settings.active_provider === 'gemini' ? "Habilitado" : "Habilitar Gemini"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Notification Sound Settings */}
        <Card className="border-2 border-primary/20 shadow-md">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-100 rounded-lg dark:bg-blue-900/30 text-blue-600 dark:text-blue-400">
                <Bot className="w-6 h-6" />
              </div>
              <div>
                <CardTitle>Sons da IA</CardTitle>
                <CardDescription>Configure o aviso sonoro para quando a IA responder.</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between space-x-2">
              <Label htmlFor="beep-enabled" className="flex flex-col space-y-1">
                <span>Ativar Beep de Resposta</span>
                <span className="text-xs font-normal text-muted-foreground">Emite um som sempre que a IA enviar uma mensagem.</span>
              </Label>
              <Switch 
                id="beep-enabled" 
                checked={settings.beep_enabled} 
                onCheckedChange={v => setSettings({...settings, beep_enabled: v})}
              />
            </div>
            <div className="space-y-2">
              <Label>Escolher Som do Beep</Label>
              <Select 
                value={settings.beep_sound} 
                onValueChange={v => {
                  setSettings({...settings, beep_sound: v});
                  const audio = new Audio(v);
                  audio.play().catch(e => console.error("Erro ao reproduzir áudio:", e));
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o som" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="/sounds/notification.mp3">Notificação Padrão</SelectItem>
                  <SelectItem value="/sounds/police.mp3">Sirene Policial</SelectItem>
                  <SelectItem value="/sounds/ambulance.mp3">Sirene Ambulância</SelectItem>
                  <SelectItem value="/sounds/success.mp3">Sucesso (Beep Curto)</SelectItem>
                  <SelectItem value="/sounds/alert.mp3">Alerta (Beep Médio)</SelectItem>
                  <SelectItem value="/sounds/magic.mp3">Mágico (Efeito Especial)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>
      </div>
      
      {/* AI Prompt Configuration Card */}
      <Card className="border-2 border-primary/20 shadow-lg overflow-hidden bg-gradient-to-br from-white to-blue-50/30">
        <CardHeader className="border-b bg-white/50">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-500 rounded-lg text-white shadow-md">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <CardTitle>Configuração de Prompt da IA</CardTitle>
                <CardDescription>Defina o comportamento e personalidade da Inteligência Artificial.</CardDescription>
              </div>
            </div>
            <div className="flex gap-2">
              {!isEditingPrompt ? (
                <Button variant="outline" size="sm" onClick={() => setIsEditingPrompt(true)}>
                  <Edit className="w-4 h-4 mr-2" /> Alterar
                </Button>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => setIsEditingPrompt(false)}>
                  Cancelar
                </Button>
              )}
              
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm" className="text-destructive hover:bg-destructive/10">
                    <Trash2 className="w-4 h-4 mr-2" /> Excluir
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Tem certeza disso?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Esta ação irá remover o prompt customizado e a IA voltará a usar as configurações padrão do sistema.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDeletePrompt} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                      Sim, excluir
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>

              <Button onClick={handleSave} disabled={saving} className="bg-primary hover:bg-primary/90 shadow-md">
                <Save className="w-4 h-4 mr-2" /> {saving ? "Salvando..." : "Salvar"}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6 space-y-4">
          <div className="relative">
            <Textarea
              placeholder="Digite o prompt para a IA... Ex: Você é um assistente técnico especializado em TI..."
              className={`min-h-[250px] text-base leading-relaxed p-4 transition-all duration-300 bg-white/80 border-2 ${isEditingPrompt ? 'border-primary ring-2 ring-primary/10 shadow-inner' : 'border-transparent cursor-default focus-visible:ring-0'}`}
              value={settings.system_prompt || ""}
              onChange={(e) => setSettings({ ...settings, system_prompt: e.target.value })}
              readOnly={!isEditingPrompt}
            />
            {!isEditingPrompt && (
              <div className="absolute inset-0 bg-transparent" onClick={() => setIsEditingPrompt(true)} />
            )}
          </div>

          <AnimatePresence>
            {saving && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="space-y-2 py-4"
              >
                <div className="flex justify-between text-xs font-medium text-primary">
                  <span>Salvando configurações...</span>
                  <span>{saveProgress}%</span>
                </div>
                <Progress value={saveProgress} className="h-2 bg-blue-100" />
              </motion.div>
            )}

            {showSuccess && (
              <motion.div
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                className="flex flex-col items-center justify-center py-6 gap-4"
              >
                <div className="relative">
                  <motion.div
                    animate={{ 
                      scale: [1, 1.2, 1],
                      rotate: [0, -10, 10, 0]
                    }}
                    transition={{ duration: 0.5, repeat: 2 }}
                    className="p-4 bg-green-500 rounded-full shadow-[0_0_20px_rgba(34,197,94,0.5)]"
                  >
                    <ThumbsUp className="w-12 h-12 text-white" />
                  </motion.div>
                  <motion.div
                    animate={{ 
                      opacity: [0, 1, 0],
                      scale: [0.5, 1.5, 0.5],
                    }}
                    transition={{ duration: 1.5, repeat: Infinity }}
                    className="absolute -top-4 -right-4"
                  >
                    <Sparkles className="w-8 h-8 text-yellow-400 fill-yellow-400" />
                  </motion.div>
                  <motion.div
                    animate={{ 
                      opacity: [0, 1, 0],
                      scale: [0.5, 1.2, 0.5],
                    }}
                    transition={{ duration: 1.2, repeat: Infinity, delay: 0.3 }}
                    className="absolute -bottom-2 -left-4"
                  >
                    <Sparkles className="w-6 h-6 text-yellow-300 fill-yellow-300" />
                  </motion.div>
                </div>
                <h3 className="text-xl font-bold text-green-600">Configurações Salvas!</h3>
              </motion.div>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>

      <Card className="bg-muted/30">
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <Bot className="w-4 h-4 text-primary" /> Como funciona o Prompt?
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground leading-relaxed">
            O prompt é o "cérebro" da IA. Ele define como ela deve responder aos usuários, qual tom usar e quais informações priorizar.
            Ao personalizar o prompt, você pode fazer com que a IA se comporte exatamente como um especialista técnico da FACOM.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
