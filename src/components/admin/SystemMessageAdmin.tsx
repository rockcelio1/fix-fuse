import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Save, RefreshCw, Play, Eye } from "lucide-react";
import { showSystemMessage, MessageAnimationType } from "@/lib/system-messages";

export function SystemMessageAdmin() {
  const { user } = useCurrentUser();
  const [settings, setSettings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchSettings = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("system_message_settings" as any)
      .select("*")
      .order("message_type");
    if (error) {
      toast.error("Erro ao carregar configurações: " + error.message);
    } else {
      setSettings(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleUpdateAnimation = async (type: string, animation: string) => {
    try {
      const { error } = await supabase
        .from("system_message_settings" as any)
        .update({ animation_type: animation, updated_at: new Date().toISOString() })
        .eq("message_type", type);

      if (error) {
        toast.error("Erro ao atualizar: " + error.message);
      } else {
        toast.success(`Animação para "${type}" atualizada!`);
        fetchSettings();
      }
    } catch (e: any) {
      console.error("Critical error updating animation:", e);
      toast.error("Erro de conexão ao atualizar animação.");
    }
  };

  const handlePreview = (type: string, animation: string) => {
    const messages = {
      success: "Operação realizada com sucesso!",
      error: "Ocorreu um erro inesperado.",
      warning: "Atenção: verifique os dados informados.",
      info: "Nova atualização disponível no sistema.",
      draft: "Rascunho salvo automaticamente."
    };

    showSystemMessage({
      title: `Teste: ${type.toUpperCase()}`,
      description: messages[type as keyof typeof messages] || "Mensagem de teste do sistema.",
      type: type as any,
      animation: animation as MessageAnimationType
    });
  };

  if (loading) return <div className="flex justify-center p-12"><RefreshCw className="animate-spin h-8 w-8 text-primary" /></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Administração de Mensagens</h2>
        <Button variant="outline" size="sm" onClick={fetchSettings} className="gap-2">
          <RefreshCw className="h-4 w-4" /> Atualizar
        </Button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {settings.map((s) => (
          <Card key={s.message_type} className="border-2 border-blue-100 shadow-md hover:shadow-lg transition-shadow">
            <CardHeader className="bg-blue-50 py-3 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-bold uppercase text-blue-800">
                {s.message_type}
              </CardTitle>
              <Button 
                variant="ghost" 
                size="sm" 
                className="h-7 px-2 text-blue-600 hover:bg-blue-100"
                onClick={() => handlePreview(s.message_type, s.animation_type)}
              >
                <Eye className="h-4 w-4 mr-1" /> Testar
              </Button>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Estilo de Animação</label>
                <Select 
                  value={s.animation_type} 
                  onValueChange={(val) => handleUpdateAnimation(s.message_type, val)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Selecione..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fade">Fade (Suave)</SelectItem>
                    <SelectItem value="slide">Slide (Lateral)</SelectItem>
                    <SelectItem value="curtain">Curtain (Cortina)</SelectItem>
                    <SelectItem value="cascade">Cascade (Cascata)</SelectItem>
                    <SelectItem value="zoom">Zoom (Foco)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
