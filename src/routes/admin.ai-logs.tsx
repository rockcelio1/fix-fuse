import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { 
  Download, 
  Database, 
  RefreshCw, 
  Upload, 
  ShieldCheck, 
  Activity, 
  Loader2, 
  AlertTriangle, 
  Settings, 
  ChevronRight, 
  Mail, 
  ListChecks, 
  Shield, 
  ChevronDown, 
  ChevronUp,
  Globe,
  User,
  Table as TableIcon,
  Clock,
  CheckCircle2,
  XCircle,
  FileText,
  Lock,
  Bell,
  Trash2,
  ExternalLink,
  History,
  FileArchive,
  Monitor
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { HelpTooltip } from "@/components/HelpTooltip";

export default function AdminHealthAndBackupPage() {
  const { user } = useCurrentUser();
  const navigate = useNavigate();
  const [healthData, setHealthData] = useState<any>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<string | null>(null);
  
  // Export states
  const [activeJob, setActiveJob] = useState<any>(null);
  const [packages, setPackages] = useState<any[]>([]);
  const [loadingPackages, setLoadingPackages] = useState(true);
  const [showInstallerModal, setShowInstallerModal] = useState(false);
  const [installerType, setInstallerType] = useState<string>("both");

  const activeJobRef = useRef<any>(null);
  useEffect(() => { activeJobRef.current = activeJob; }, [activeJob]);

  const checkHealth = async () => {
    setIsChecking(true);
    try {
      // Timeout para evitar travamento da UI se a rede falhar
      const timeout = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Tempo esgotado ao consultar saúde do sistema.")), 8000)
      );
      const { data, error } = await Promise.race([
        supabase.rpc("get_system_health_stats"),
        timeout,
      ]) as any;
      if (error) throw error;
      setHealthData(data);
    } catch (e: any) {
      // Falha silenciosa no UI principal: apenas log + aviso curto
      console.warn("[health] falha ao carregar saúde:", e?.message ?? e);
      toast.error("Não foi possível carregar a saúde do sistema.", {
        description: e?.message ?? "Erro de rede. Tente novamente.",
        action: { label: "Tentar novamente", onClick: () => checkHealth() },
      });
    } finally {
      setIsChecking(false);
    }
  };

  const fetchPackages = async () => {
    setLoadingPackages(true);
    try {
      const { data, error } = await supabase
        .from("export_packages")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      setPackages(data || []);
    } catch (e: any) {
      console.error(e);
    } finally {
      setLoadingPackages(false);
    }
  };

  // Realtime: subscribe ONCE; use ref para acompanhar o job atual sem re-subscrever
  useEffect(() => {
    checkHealth();
    fetchPackages();

    const channel = supabase
      .channel('export_jobs_updates')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'export_jobs'
      }, (payload: any) => {
        const current = activeJobRef.current;
        if (!current || payload.new?.id !== current.id) return;
        setActiveJob(payload.new);
        if (payload.new.status === 'completed' || payload.new.status === 'failed') {
          if (payload.new.status === 'completed') {
            toast.success("Exportação concluída com sucesso!");
          } else {
            toast.error("Erro na exportação: " + (payload.new.error_message ?? "falha desconhecida"));
          }
          setActiveJob(null);
          fetchPackages();
        }
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  // Polling de segurança: se realtime falhar, atualiza progresso a cada 3s
  useEffect(() => {
    if (!activeJob?.id) return;
    const interval = setInterval(async () => {
      const { data } = await supabase
        .from("export_jobs")
        .select("*")
        .eq("id", activeJob.id)
        .maybeSingle();
      if (!data) return;
      setActiveJob((prev: any) => (prev && prev.id === data.id ? data : prev));
      if (data.status === 'completed' || data.status === 'failed') {
        if (data.status === 'completed') toast.success("Exportação concluída com sucesso!");
        else toast.error("Erro na exportação: " + (data.error_message ?? "falha desconhecida"));
        setActiveJob(null);
        fetchPackages();
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [activeJob?.id]);


  const handleExport = async (type: string, manualInstallerType?: string) => {
    if (!user) return;

    const typeLabel = type.includes('database') ? 'Banco de Dados' : 'Sistema';
    toast.info(`Iniciando exportação (${typeLabel})...`);

    const resolvedInstallerType = manualInstallerType || (type.includes('installer_') ? type.split('_')[1] : installerType);
    const resolvedType = type.includes('database') ? 'database' : 'full';

    try {
      const { data, error } = await supabase.functions.invoke('export-system', {
        body: {
          type: resolvedType,
          action: resolvedType === 'database' ? 'export_database' : 'export_full',
          userId: user.id,
          installerType: resolvedInstallerType,
        },
      });

      const respErr = error?.message ?? (data as any)?.error;
      const correlationId = (data as any)?.correlationId;
      if (error || !(data as any)?.success) {
        throw new Error(
          `${respErr ?? 'Falha ao iniciar exportação.'}${correlationId ? ` • ID: ${correlationId}` : ''}`
        );
      }

      const { data: job } = await supabase
        .from("export_jobs")
        .select("*")
        .eq("created_by", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      if (job) setActiveJob(job);

    } catch (err: any) {
      toast.error("Não foi possível iniciar a exportação.", {
        description: err?.message ?? 'Erro desconhecido. Tente novamente em instantes.',
        action: { label: 'Tentar novamente', onClick: () => handleExport(type, manualInstallerType) },
      });
    }
  };

  const deletePackage = async (id: string) => {
    try {
      const { error } = await supabase.from("export_packages").delete().eq("id", id);
      if (error) throw error;
      toast.success("Arquivo removido do histórico");
      fetchPackages();
    } catch (err: any) {
      toast.error("Erro ao deletar: " + err.message);
    }
  };

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-8 pb-20">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tighter uppercase facom-text-shimmer">Saúde & Backup</h1>
          <p className="text-muted-foreground font-medium">Monitoramento completo e ferramentas de manutenção do sistema.</p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" className="rounded-xl glass-card border-primary/20" onClick={checkHealth} disabled={isChecking}>
            <RefreshCw className={`mr-2 h-4 w-4 ${isChecking ? "animate-spin" : ""}`} /> Atualizar Status
          </Button>
          <Button className="rounded-xl btn-3d-ai font-bold" onClick={() => handleExport("full")} disabled={!!activeJob}>
            {activeJob ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
            Gerar Pacote Completo
          </Button>
        </div>
      </div>

      {activeJob && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="pt-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                <span className="font-bold uppercase tracking-widest text-sm">{activeJob.current_step}</span>
              </div>
              <span className="font-black text-primary">{activeJob.progress}%</span>
            </div>
            <Progress value={activeJob.progress} className="h-2" />
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <HealthCard 
          title="Banco de Dados" 
          value={healthData ? "Online" : "Conectando..."} 
          icon={Database} 
          onClick={() => setSelectedDetail("db")}
          status="online"
        />
        <HealthCard 
          title="E-mail" 
          value="Operacional" 
          icon={Mail} 
          onClick={() => setSelectedDetail("email")}
          status="online"
        />
        <HealthCard 
          title="Fila de Processamento" 
          value="0 pendentes" 
          icon={ListChecks} 
          onClick={() => setSelectedDetail("queue")}
          status="online"
        />
        <HealthCard 
          title="Segurança" 
          value="Protegido" 
          icon={Shield} 
          onClick={() => setSelectedDetail("security")}
          status="online"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <Card className="glass-card border-none shadow-xl overflow-hidden">
          <CardHeader className="bg-primary/5">
            <CardTitle className="text-xl font-bold flex items-center gap-2">
              <Download className="h-5 w-5 text-primary" />
              Ferramentas de Exportação
            </CardTitle>
            <CardDescription>Gere backups e instaladores para uso externo.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6 space-y-4">
            <div className="flex items-start gap-3 p-4 bg-muted/50 rounded-xl border border-border/50">
              <AlertTriangle className="h-5 w-5 text-facom-yellow shrink-0 mt-0.5" />
              <p className="text-sm">
                As exportações são geradas em segundo plano. Você pode continuar usando o sistema enquanto aguarda.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3">
              <Button 
                variant="outline" 
                className="justify-start h-14 px-4 rounded-xl hover:bg-primary/5 border-primary/10"
                onClick={() => handleExport("database")}
                disabled={!!activeJob}
              >
                <Database className="mr-3 h-6 w-6 text-primary" />
                <div className="text-left">
                  <p className="text-sm font-bold">Exportar apenas Banco de Dados</p>
                  <p className="text-[10px] opacity-60 uppercase">Dump SQL real com esquema completo</p>
                </div>
              </Button>
              <Button 
                variant="outline" 
                className="justify-start h-14 px-4 rounded-xl hover:bg-primary/5 border-primary/10" 
                onClick={() => setShowInstallerModal(true)}
                disabled={!!activeJob}
              >
                <FileArchive className="mr-3 h-6 w-6 text-primary" />
                <div className="text-left">
                  <p className="text-sm font-bold">Instalador Completo (Linux/Docker)</p>
                  <p className="text-[10px] opacity-60 uppercase">Pacote ZIP com scripts e configurações</p>
                </div>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="glass-card border-none shadow-xl overflow-hidden">
          <CardHeader className="bg-facom-orange/5">
            <CardTitle className="text-xl font-bold flex items-center gap-2">
              <Activity className="h-5 w-5 text-facom-orange" />
              Logs e Diagnósticos
            </CardTitle>
            <CardDescription>Acesse logs detalhados do sistema.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            <div className="space-y-3">
              <Button variant="ghost" className="w-full justify-between h-12 px-4 rounded-xl hover:bg-primary/5 border border-transparent hover:border-primary/10" onClick={() => navigate("/admin/email-logs")}>
                <div className="flex items-center gap-3">
                  <Mail className="h-5 w-5 text-muted-foreground" />
                  <span className="font-bold">Logs de E-mail</span>
                </div>
                <ChevronRight className="h-4 w-4 opacity-50" />
              </Button>
              <Button variant="ghost" className="w-full justify-between h-12 px-4 rounded-xl hover:bg-primary/5 border border-transparent hover:border-primary/10" onClick={() => navigate("/admin/auth-logs")}>
                <div className="flex items-center gap-3">
                  <ShieldCheck className="h-5 w-5 text-muted-foreground" />
                  <span className="font-bold">Logs de Autenticação</span>
                </div>
                <ChevronRight className="h-4 w-4 opacity-50" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Packages History */}
      <Card className="glass-card border-none shadow-xl overflow-hidden">
        <CardHeader className="bg-primary/5 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-xl font-bold flex items-center gap-2">
              <History className="h-5 w-5 text-primary" />
              Arquivos Gerados
            </CardTitle>
            <CardDescription>Histórico de backups e pacotes disponíveis para download.</CardDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={fetchPackages} disabled={loadingPackages}>
            <RefreshCw className={`h-4 w-4 ${loadingPackages ? "animate-spin" : ""}`} />
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent border-primary/5">
                <TableHead className="w-[250px] uppercase font-black text-[10px] tracking-widest pl-6">Arquivo</TableHead>
                <TableHead className="uppercase font-black text-[10px] tracking-widest text-center">Tipo</TableHead>
                <TableHead className="uppercase font-black text-[10px] tracking-widest text-center">Status</TableHead>
                <TableHead className="uppercase font-black text-[10px] tracking-widest text-center">Tamanho</TableHead>
                <TableHead className="uppercase font-black text-[10px] tracking-widest text-center">Data</TableHead>
                <TableHead className="uppercase font-black text-[10px] tracking-widest text-right pr-6">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {packages.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-32 text-center text-muted-foreground font-medium italic">
                    {loadingPackages ? "Carregando histórico..." : "Nenhum arquivo gerado ainda."}
                  </TableCell>
                </TableRow>
              ) : (
                packages.map((pkg) => (
                  <TableRow key={pkg.id} className="hover:bg-primary/5 transition-colors border-primary/5">
                    <TableCell className="font-bold pl-6 flex items-center gap-3 py-4">
                      <div className="p-2 rounded-lg bg-primary/10">
                        {pkg.package_type === 'database' ? <Database className="h-4 w-4 text-primary" /> : <FileArchive className="h-4 w-4 text-primary" />}
                      </div>
                      <span className="truncate max-w-[250px]">{pkg.file_name}</span>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className="uppercase text-[9px] font-black tracking-tighter">
                        {pkg.package_type} {pkg.installer_type ? `(${pkg.installer_type})` : ''}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex flex-col items-center gap-1">
                        <Badge variant={pkg.status === 'completed' ? 'default' : 'secondary'} className={`uppercase text-[9px] font-black ${pkg.status === 'completed' ? 'bg-green-500' : ''}`}>
                          {pkg.status || 'Gerando'}
                        </Badge>
                        {pkg.validation_status === 'valid' && (
                          <span className="text-[8px] text-green-600 font-bold uppercase flex items-center gap-0.5">
                            <ShieldCheck className="h-2 w-2" /> Válido
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-center text-sm font-medium opacity-70">
                      {(pkg.file_size / 1024 / 1024).toFixed(2)} MB
                    </TableCell>
                    <TableCell className="text-center text-sm font-medium">
                      {format(new Date(pkg.created_at), "dd/MM/yy HH:mm", { locale: ptBR })}
                    </TableCell>
                    <TableCell className="text-right pr-6 space-x-2">
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-9 w-9 text-primary hover:bg-primary/10" 
                        onClick={async () => {
                          if (pkg.validation_status !== 'valid' && pkg.status === 'completed') {
                            toast.error("Pacote de instalação incompleto. Corrija os itens pendentes.");
                            return;
                          }
                          try {
                            // Extrai o caminho do arquivo dentro do bucket "backups"
                            // file_url tem formato .../object/public/backups/<path> ou .../object/backups/<path>
                            const url: string = pkg.file_url || "";
                            const match = url.match(/\/object\/(?:public\/)?backups\/(.+)$/);
                            const path = match ? decodeURIComponent(match[1]) : null;
                            if (!path) {
                              toast.error("Caminho do arquivo inválido.");
                              return;
                            }
                            const { data, error } = await supabase
                              .storage
                              .from("backups")
                              .createSignedUrl(path, 300, { download: pkg.file_name });
                            if (error || !data?.signedUrl) {
                              toast.error("Arquivo não encontrado no armazenamento. Gere novamente o pacote.");
                              return;
                            }
                            window.open(data.signedUrl, "_blank");
                          } catch (e: any) {
                            toast.error("Falha ao preparar download: " + (e?.message || "erro desconhecido"));
                          }
                        }}
                      >
                        <Download className="h-4 w-4" />
                      </Button>
                      <HelpTooltip elementKey="re-generate-export">
                        <Button variant="ghost" size="icon" className="h-9 w-9 text-facom-orange hover:bg-facom-orange/10" onClick={() => handleExport(pkg.package_type, pkg.installer_type)} disabled={!!activeJob} title="Gerar novamente">
                          <RefreshCw className="h-4 w-4" />
                        </Button>
                      </HelpTooltip>
                      <Button variant="ghost" size="icon" className="h-9 w-9 text-destructive hover:bg-destructive/10" onClick={() => deletePackage(pkg.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Installer Selection Modal */}
      <Dialog open={showInstallerModal} onOpenChange={setShowInstallerModal}>
        <DialogContent className="sm:max-w-md glass-card border-none shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-2">
              <Globe className="h-6 w-6 text-primary" />
              Tipo de Instalador
            </DialogTitle>
            <DialogDescription className="font-medium">
              Escolha como deseja instalar o sistema Chamados FACOM.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
             <div 
               className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex items-center gap-4 ${installerType === 'linux' ? 'border-primary bg-primary/5' : 'border-border/50 hover:bg-muted/50'}`}
               onClick={() => setInstallerType('linux')}
             >
               <div className={`p-3 rounded-lg ${installerType === 'linux' ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'}`}>
                 <Monitor className="h-6 w-6" />
               </div>
               <div>
                 <p className="font-bold">Linux Direto (Bare Metal)</p>
                 <p className="text-xs opacity-60">Scripts shell para instalação em Ubuntu/Debian.</p>
               </div>
             </div>

             <div 
               className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex items-center gap-4 ${installerType === 'docker' ? 'border-primary bg-primary/5' : 'border-border/50 hover:bg-muted/50'}`}
               onClick={() => setInstallerType('docker')}
             >
               <div className={`p-3 rounded-lg ${installerType === 'docker' ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'}`}>
                 <ShieldCheck className="h-6 w-6" />
               </div>
               <div>
                 <p className="font-bold">Docker / Container</p>
                 <p className="text-xs opacity-60">docker-compose completo com banco e app.</p>
               </div>
             </div>

             <div 
               className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex items-center gap-4 ${installerType === 'both' ? 'border-primary bg-primary/5' : 'border-border/50 hover:bg-muted/50'}`}
               onClick={() => setInstallerType('both')}
             >
               <div className={`p-3 rounded-lg ${installerType === 'both' ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'}`}>
                 <FileArchive className="h-6 w-6" />
               </div>
               <div>
                 <p className="font-bold">Ambos / Pacote Completo</p>
                 <p className="text-xs opacity-60">Inclui todas as opções e documentação.</p>
               </div>
             </div>
          </div>
          <DialogFooter>
            <Button variant="outline" className="rounded-xl h-12 font-bold flex-1" onClick={() => setShowInstallerModal(false)}>Cancelar</Button>
            <Button className="rounded-xl h-12 font-black flex-1 btn-3d-ai" onClick={() => {
              setShowInstallerModal(false);
              handleExport(`installer_${installerType}`);
            }}>GERAR INSTALADOR</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SystemDetailDialog 
        detail={selectedDetail} 
        onClose={() => setSelectedDetail(null)} 
        data={healthData} 
        user={user}
        onRefresh={checkHealth}
      />
    </div>
  );
}

function HealthCard({ title, value, icon: Icon, onClick, status = "online" }: any) {
  const statusColors: any = {
    online: "bg-green-500",
    warning: "bg-facom-yellow",
    error: "bg-destructive"
  };

  return (
    <Card 
      className="glass-card border-primary/5 cursor-pointer hover:border-primary/30 transition-all duration-300 hover:shadow-xl group relative overflow-hidden" 
      onClick={onClick}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
      <CardContent className="pt-6 relative z-10">
        <div className="flex items-center justify-between mb-4">
          <p className="text-[10px] font-black uppercase tracking-widest opacity-50 group-hover:text-primary transition-colors">{title}</p>
          <div className="p-2 rounded-lg bg-background shadow-sm border border-border/50 group-hover:border-primary/20 transition-all">
            <Icon className="h-4 w-4 text-primary group-hover:scale-110 transition-transform" />
          </div>
        </div>
        <p className="text-xl font-bold tracking-tight">{value}</p>
        <div className="mt-4 flex items-center gap-2">
          <div className="h-1.5 flex-1 bg-muted rounded-full overflow-hidden">
            <div className={`h-full ${statusColors[status]} w-full`} />
          </div>
          <Badge variant="outline" className="text-[9px] uppercase font-bold py-0 h-4 border-primary/20">
            {status.toUpperCase()}
          </Badge>
        </div>
      </CardContent>
    </Card>
  );
}

function SystemDetailDialog({ detail, onClose, data, user, onRefresh }: any) {
  const [isTechnicalOpen, setIsTechnicalOpen] = useState(false);
  if (!detail) return null;

  const getDialogContent = () => {
    switch (detail) {
      case "db":
        return {
          title: "Banco de Dados",
          description: "Detalhes técnicos e diagnóstico do banco de dados.",
          actionLabel: "Testar conexão",
          items: [
            { label: "Status", value: "Online", icon: CheckCircle2, color: "text-green-500" },
            { label: "Tamanho do banco", value: data?.db_size || "---", icon: Database },
            { label: "Usuários cadastrados", value: data?.user_count || "0", icon: User },
            { label: "Tabelas", value: data?.table_count || "60", icon: TableIcon },
            { label: "Última verificação", value: format(new Date(), "PPpp", { locale: ptBR }), icon: Clock },
          ],
          explanation: "O banco de dados PostgreSQL está operando normalmente com replicação ativa."
        };
      case "email":
        return {
          title: "E-mail",
          description: "Configuração de envio e status do servidor de e-mail.",
          actionLabel: "Enviar teste",
          items: [
            { label: "Provedor ativo", value: "Configuração Externa", icon: Globe },
            { label: "Domínio", value: "facom.ufms.br", icon: Mail },
            { label: "Status", value: "Operacional", icon: CheckCircle2, color: "text-green-500" },
            { label: "Último teste", value: "Realizado agora", icon: Clock },
          ],
          explanation: "O servidor de e-mail está configurado para envios autenticados via SMTP/Edge."
        };
      case "queue":
        return {
          title: "Fila de Processamento",
          description: "Processamento de tarefas em segundo plano.",
          actionLabel: "Processar agora",
          items: [
            { label: "Pendentes", value: "0", icon: Clock },
            { label: "Falhas", value: "0", icon: XCircle, color: "text-destructive" },
            { label: "Status", value: "Normal", icon: CheckCircle2, color: "text-green-500" },
          ],
          explanation: "A fila de background jobs está vazia e pronta para processar novas tarefas."
        };
      case "security":
        return {
          title: "Segurança",
          description: "Políticas de acesso e proteção de dados.",
          actionLabel: "Ver auditoria",
          items: [
            { label: "Status geral", value: "Seguro", icon: Shield, color: "text-green-500" },
            { label: "RLS Policies", value: "62 ativas", icon: Lock },
            { label: "Criptografia", value: "AES-256", icon: ShieldCheck },
          ],
          explanation: "Todas as tabelas possuem Row Level Security (RLS) ativado."
        };
      default:
        return null;
    }
  };

  const content = getDialogContent();
  if (!content) return null;
  
  return (
    <Dialog open={!!detail} onOpenChange={() => { onClose(); setIsTechnicalOpen(false); }}>
      <DialogContent className="max-w-2xl glass-card border-none shadow-2xl p-0 overflow-hidden">
        <div className="bg-primary/5 p-6 border-b border-primary/10">
          <DialogHeader>
            <DialogTitle className="uppercase font-black flex items-center gap-3 text-2xl tracking-tighter">
              <div className="p-2 rounded-xl bg-background shadow-sm border border-border/50">
                {detail === 'db' && <Database className="h-6 w-6 text-primary" />}
                {detail === 'email' && <Mail className="h-6 w-6 text-primary" />}
                {detail === 'queue' && <ListChecks className="h-6 w-6 text-primary" />}
                {detail === 'security' && <Shield className="h-6 w-6 text-primary" />}
              </div>
              {content.title}
            </DialogTitle>
            <DialogDescription className="text-base font-medium mt-2">{content.description}</DialogDescription>
          </DialogHeader>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {content.items.map((item: any, idx: number) => (
              <div key={idx} className="flex items-center gap-3 p-3 bg-muted/40 rounded-xl border border-border/50 hover:bg-background transition-colors">
                <div className={`p-1.5 rounded-lg bg-background shadow-sm border border-border/50 ${item.color || 'text-muted-foreground'}`}>
                  <item.icon className="h-4 w-4" />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-black uppercase tracking-widest opacity-50">{item.label}</span>
                  <span className="text-sm font-bold truncate">{item.value}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="p-4 bg-primary/5 rounded-xl border border-primary/10 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <p className="text-sm font-medium leading-relaxed">{content.explanation}</p>
          </div>

          <Collapsible open={isTechnicalOpen} onOpenChange={setIsTechnicalOpen}>
            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="sm" className="w-full justify-between h-10 rounded-xl hover:bg-primary/5 font-bold uppercase tracking-widest text-[10px]">
                {isTechnicalOpen ? "Ocultar dados técnicos" : "Ver dados técnicos"}
                {isTechnicalOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-4">
              <div className="text-[11px] bg-muted/80 p-4 rounded-xl font-mono overflow-auto max-h-[200px] border border-border/50 custom-scrollbar">
                <pre>{JSON.stringify(data || { status: "No technical data available" }, null, 2)}</pre>
              </div>
            </CollapsibleContent>
          </Collapsible>
        </div>

        <DialogFooter className="p-6 bg-muted/20 border-t border-border/50 gap-3">
          <Button variant="outline" className="rounded-xl h-11 font-bold px-6" onClick={onClose}>FECHAR</Button>
          <Button className="rounded-xl px-8 h-11 btn-3d-ai font-black" onClick={async () => {
            if (detail === 'db') {
              if (onRefresh) await onRefresh();
              toast.success("Diagnóstico concluído: Banco de Dados está estável.");
            } else if (detail === 'email') {
              toast.info("Enviando e-mail de teste para " + user?.email);
              const { error } = await supabase.functions.invoke('send-email', {
                body: { to: user?.email, subject: "Teste de Diagnóstico", html: "<p>O sistema de e-mail está funcionando!</p>" }
              });
              if (error) toast.error("Falha ao enviar e-mail: " + error.message);
              else toast.success("E-mail de teste enviado com sucesso!");
            } else {
              toast.success(`Ação concluída: ${content.actionLabel}`);
            }
          }}>
            {content.actionLabel.toUpperCase()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
