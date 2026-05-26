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
import { Bot, Save, Sparkles, Brain, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/admin/ai")({
  component: AISettingsPage,
});

function AISettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<any>({
    active_provider: "openai",
    openai_api_key: "",
    openai_model: "gpt-4o",
    gemini_api_key: "",
    gemini_model: "gemini-1.5-pro"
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
    try {
      const { error } = await supabase.from("ai_settings").upsert({
        ...settings,
        updated_at: new Date().toISOString()
      });
      if (error) throw error;
      toast.success("Configurações de IA salvas com sucesso.");
    } catch (error: any) {
      toast.error("Erro ao salvar: " + error.message);
    } finally {
      setSaving(false);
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
          <h1 className="text-2xl font-bold tracking-tight">Configuração de Inteligência Artificial</h1>
          <p className="text-muted-foreground">Gerencie os provedores de IA e modelos utilizados no sistema.</p>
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
      </div>
      
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <Bot className="w-4 h-4" /> Resumo do Funcionamento
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            A IA selecionada (marcada em verde) será utilizada para o assistente de suporte inteligente. 
            Certifique-se de que a chave de API fornecida tem créditos suficientes e as permissões necessárias para o modelo selecionado.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
