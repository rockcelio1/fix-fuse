import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Bot, Loader2, Save, Eye, EyeOff, History, RotateCcw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";

const DEFAULT_PROMPT = `Você é o Assistente Inteligente da FACOM (Central de Chamados).
Seu objetivo é ajudar o usuário a resolver problemas técnicos simples (TI, Manutenção, Sistemas) ANTES de ele precisar abrir um chamado oficial.
Seja conciso, educado e forneça passos práticos.
Suas respostas devem ser sempre em português brasileiro.
Se o problema parecer complexo ou exigir intervenção física técnica, sugira gentilmente que ele abra o chamado.`;

export function AIPromptCard() {
  const [prompt, setPrompt] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rowId, setRowId] = useState<string | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const { data, error } = await supabase
        .from("ai_settings")
        .select("id, system_prompt, openai_api_key")
        .maybeSingle();
      if (!error && data) {
        setRowId(data.id);
        setPrompt(data.system_prompt || DEFAULT_PROMPT);
        setApiKey(data.openai_api_key || "");
      } else {
        setPrompt(DEFAULT_PROMPT);
      }

      const { data: histData } = await supabase
        .from("ai_prompt_history")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(10);
      
      setHistory(histData || []);
    } catch (e) {
      console.error("Erro ao carregar dados:", e);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      const payload = { 
        system_prompt: prompt,
        openai_api_key: apiKey 
      };
      
      const { error } = rowId
        ? await supabase.from("ai_settings").update(payload).eq("id", rowId)
        : await supabase.from("ai_settings").insert(payload);
      
      if (error) throw error;

      // Salvar no histórico
      await supabase.from("ai_prompt_history").insert({
        system_prompt: prompt,
        actor_id: user?.id
      });

      await fetchData();
      toast.success("Prompt da IA atualizado com sucesso.");
    } catch (e: any) {
      toast.error(e.message || "Erro ao salvar prompt.");
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreFromHistory = (oldPrompt: string) => {
    setPrompt(oldPrompt);
    setShowHistory(false);
    toast.info("Prompt restaurado da versão anterior.");
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-primary" />
            <CardTitle>Configurações da IA</CardTitle>
          </div>
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => setShowHistory(true)}
            className="h-8 text-[10px] font-bold uppercase tracking-wider"
          >
            <History className="w-3 h-3 mr-1" />
            Ver Versões
          </Button>
        </div>
        <CardDescription>
          Gerencie o prompt do sistema e a chave de API de forma segura.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="py-8 text-center">
            <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <Label htmlFor="ai-prompt">System Prompt</Label>
              <Textarea
                id="ai-prompt"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={10}
                className="font-mono text-xs"
                placeholder="Instruções de comportamento da IA..."
              />
              <p className="text-[11px] text-muted-foreground">
                Este prompt é usado em todas as conversas com o assistente. Seja claro e específico.
              </p>
            </div>

            <div className="space-y-2 pt-4 border-t border-primary/5">
              <Label htmlFor="ai-api-key">OpenAI API Key (Chave do Sistema)</Label>
              <div className="relative">
                <Input
                  id="ai-api-key"
                  type={showApiKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="h-9 text-xs pr-10"
                  placeholder="sk-..."
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-9 w-9 text-muted-foreground hover:text-foreground"
                  onClick={() => setShowApiKey(!showApiKey)}
                >
                  {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground">
                Esta chave é salva de forma segura no backend e não é exposta a usuários comuns.
              </p>
            </div>

            <div className="flex gap-2 justify-end pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setPrompt(DEFAULT_PROMPT);
                  toast.info("Prompt padrão restaurado (não esqueça de salvar).");
                }}
                disabled={saving}
                className="h-8 text-[10px] font-bold"
              >
                <RotateCcw className="w-3 h-3 mr-1" />
                Restaurar Padrão
              </Button>
              <Button 
                size="sm" 
                onClick={handleSave} 
                disabled={saving}
                className="h-8 text-[10px] font-bold"
              >
                {saving ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Save className="h-3 w-3 mr-1" />}
                Salvar Configurações
              </Button>
            </div>
          </>
        )}
      </CardContent>

      <Dialog open={showHistory} onOpenChange={setShowHistory}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5" />
              Histórico de Prompts (Últimas 10 Versões)
            </DialogTitle>
            <DialogDescription>
              Visualize ou restaure versões anteriores do prompt da IA.
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[60vh] mt-4">
            <div className="space-y-4 pr-4">
              {history.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground italic">
                  Nenhuma versão anterior encontrada.
                </div>
              ) : (
                history.map((item, index) => (
                  <div key={item.id} className="p-4 rounded-lg border bg-muted/30 space-y-2 relative group">
                    <div className="flex justify-between items-start">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                        Versão {history.length - index}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {format(new Date(item.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                      </span>
                    </div>
                    <pre className="text-[11px] font-mono whitespace-pre-wrap line-clamp-4 text-muted-foreground">
                      {item.system_prompt}
                    </pre>
                    <div className="flex justify-end pt-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Button 
                        size="sm" 
                        variant="secondary"
                        className="h-7 text-[10px] font-bold"
                        onClick={() => handleRestoreFromHistory(item.system_prompt)}
                      >
                        Restaurar esta versão
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
