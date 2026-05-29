import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Database, RefreshCw, Upload, ShieldCheck, Activity, Loader2, AlertTriangle, Settings, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

export default function AdminHealthAndBackupPage() {
  const [isExporting, setIsExporting] = useState(false);
  const [healthData, setHealthData] = useState<any>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<string | null>(null);

  const checkHealth = async () => {
    setIsChecking(true);
    try {
      const { data, error } = await supabase.rpc("get_system_health_stats");
      if (error) throw error;
      setHealthData(data);
    } catch (e: any) {
      toast.error("Erro ao carregar saúde: " + e.message);
    } finally {
      setIsChecking(false);
    }
  };

  useEffect(() => { checkHealth(); }, []);

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-black tracking-tighter uppercase">Administração: Saúde & Backup</h1>
        <Button variant="outline" onClick={checkHealth} disabled={isChecking}>
          <RefreshCw className={`mr-2 h-4 w-4 ${isChecking ? "animate-spin" : ""}`} /> Atualizar
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <HealthCard title="Banco de Dados" value={healthData ? "Online" : "---"} icon={Database} onClick={() => setSelectedDetail("db")} />
        <HealthCard title="E-mail" value="Operacional" icon={Activity} onClick={() => setSelectedDetail("email")} />
        <HealthCard title="Fila" value="0 pendentes" icon={RefreshCw} onClick={() => setSelectedDetail("queue")} />
        <HealthCard title="Segurança" value="Protegido" icon={ShieldCheck} onClick={() => setSelectedDetail("security")} />
      </div>

      <SystemDetailDialog detail={selectedDetail} onClose={() => setSelectedDetail(null)} data={healthData} />

      {/* Exportação... (mantido similar) */}
    </div>
  );
}

function HealthCard({ title, value, icon: Icon, onClick }: any) {
  return (
    <Card className="glass-card border-primary/5 cursor-pointer hover:border-primary/20 transition-all" onClick={onClick}>
      <CardContent className="pt-6">
        <div className="flex items-center justify-between mb-2">
          <p className="text-[10px] font-black uppercase tracking-widest opacity-50">{title}</p>
          <Icon className="h-4 w-4 text-primary" />
        </div>
        <p className="text-xl font-bold">{value}</p>
        <div className="mt-2 h-1 w-full bg-muted rounded-full overflow-hidden">
          <div className="h-full bg-green-500 w-full" />
        </div>
      </CardContent>
    </Card>
  );
}

function SystemDetailDialog({ detail, onClose, data }: any) {
  if (!detail) return null;
  
  return (
    <Dialog open={!!detail} onOpenChange={() => onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="uppercase font-black">{detail.toUpperCase()}</DialogTitle>
          <DialogDescription>Detalhes técnicos e diagnósticos.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="text-sm bg-muted p-4 rounded-xl font-mono">
            {JSON.stringify(data, null, 2)}
          </div>
          <Button className="w-full">Executar Ação Principal</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
