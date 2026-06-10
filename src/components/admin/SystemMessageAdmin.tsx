import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Save, RefreshCw } from "lucide-react";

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
  };

  if (loading) return <div className="flex justify-center p-12"><RefreshCw className="animate-spin h-8 w-8 text-primary" /></div>;

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">Administração de Mensagens</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {settings.map((s) => (
          <Card key={s.message_type} className="border-2 border-blue-100 shadow-md">
            <CardHeader className="bg-blue-50 py-3">
              <CardTitle className="text-sm font-bold uppercase text-blue-800">
                Tipo: {s.message_type}
              </CardTitle>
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
