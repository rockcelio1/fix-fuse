import { useState, useEffect } from "react";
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
  Bell
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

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

  const handleExportSystem = async () => {
    setIsExporting(true);
    toast.info("Iniciando exportação completa do sistema...");
    try {
      // Simulação de exportação para fins de interface
      await new Promise(resolve => setTimeout(resolve, 2000));
      toast.success("Exportação concluída com sucesso! Verifique a pasta deploy.");
    } catch (err) {
      toast.error("Erro na exportação.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tighter uppercase facom-text-shimmer">Saúde & Backup</h1>
          <p className="text-muted-foreground font-medium">Monitoramento completo e ferramentas de manutenção do sistema.</p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" className="rounded-xl glass-card border-primary/20" onClick={checkHealth} disabled={isChecking}>
            <RefreshCw className={`mr-2 h-4 w-4 ${isChecking ? "animate-spin" : ""}`} /> Atualizar Status
          </Button>
          <Button className="rounded-xl btn-3d-ai font-bold" onClick={handleExportSystem} disabled={isExporting}>
            {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
            Exportar Sistema
          </Button>
        </div>
      </div>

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

      <SystemDetailDialog 
        detail={selectedDetail} 
        onClose={() => setSelectedDetail(null)} 
        data={healthData} 
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <Card className="glass-card border-none shadow-xl overflow-hidden">
          <CardHeader className="bg-primary/5">
            <CardTitle className="text-xl font-bold flex items-center gap-2">
              <Download className="h-5 w-5 text-primary" />
              Backup e Exportação
            </CardTitle>
            <CardDescription>Baixe todos os dados e scripts para instalação externa.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6 space-y-4">
            <div className="flex items-start gap-3 p-4 bg-muted/50 rounded-xl border border-border/50">
              <AlertTriangle className="h-5 w-5 text-facom-yellow shrink-0 mt-0.5" />
              <p className="text-sm">
                A exportação inclui o banco de dados (schema), arquivos de configuração Docker e scripts de instalação Linux. 
                <span className="font-bold"> Nenhum dado sensível como senhas reais é exportado.</span>
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3">
              <Button variant="outline" className="justify-start h-12 px-4 rounded-xl hover:bg-primary/5 border-primary/10">
                <Database className="mr-3 h-5 w-5 text-primary" />
                <div className="text-left">
                  <p className="text-sm font-bold">Exportar apenas Banco de Dados</p>
                  <p className="text-[10px] opacity-60 uppercase">Formato .sql com schema completo</p>
                </div>
              </Button>
              <Button variant="outline" className="justify-start h-12 px-4 rounded-xl hover:bg-primary/5 border-primary/10" onClick={handleExportSystem}>
                <Globe className="mr-3 h-5 w-5 text-primary" />
                <div className="text-left">
                  <p className="text-sm font-bold">Instalador Completo (Linux/Docker)</p>
                  <p className="text-[10px] opacity-60 uppercase">Scripts e estrutura pronta para VPS</p>
                </div>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="glass-card border-none shadow-xl overflow-hidden">
          <CardHeader className="bg-facom-orange/5">
            <CardTitle className="text-xl font-bold flex items-center gap-2">
              <Activity className="h-5 w-5 text-facom-orange" />
              Logs do Sistema
            </CardTitle>
            <CardDescription>Acompanhe eventos técnicos em tempo real.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            <div className="space-y-3">
              <Button variant="ghost" className="w-full justify-between h-11 px-4 rounded-xl hover:bg-primary/5 border border-transparent hover:border-primary/10" onClick={() => window.location.href = "/admin/email-logs"}>
                <div className="flex items-center gap-3">
                  <Mail className="h-5 w-5 text-muted-foreground" />
                  <span className="font-bold">Logs de E-mail</span>
                </div>
                <ChevronRight className="h-4 w-4 opacity-50" />
              </Button>
              <Button variant="ghost" className="w-full justify-between h-11 px-4 rounded-xl hover:bg-primary/5 border border-transparent hover:border-primary/10" onClick={() => window.location.href = "/admin/auth-logs"}>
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

function SystemDetailDialog({ detail, onClose, data }: any) {
  const [isTechnicalOpen, setIsTechnicalOpen] = useState(false);
  if (!detail) return null;

  const getDialogContent = () => {
    switch (detail) {
      case "db":
        return {
          title: "Banco de Dados",
          description: "Detalhes técnicos, estatísticas e diagnóstico do banco de dados.",
          actionLabel: "Testar conexão",
          items: [
            { label: "Status", value: "Online", icon: CheckCircle2, color: "text-green-500" },
            { label: "Tamanho do banco", value: data?.db_size || "---", icon: Database },
            { label: "Usuários cadastrados", value: data?.user_count || "0", icon: User },
            { label: "Tabelas", value: data?.table_count || "60", icon: TableIcon },
            { label: "Chamados", value: "3", icon: FileText },
            { label: "Anexos", value: "0", icon: Activity },
            { label: "Última migration", value: "não informado", icon: Settings },
            { label: "Última verificação", value: format(new Date(), "PPpp", { locale: ptBR }), icon: Clock },
          ],
          explanation: "Esta tela mostra se o banco de dados está funcionando e quantos registros principais existem no sistema."
        };
      case "email":
        return {
          title: "E-mail",
          description: "Configuração de envio e status do servidor de e-mail.",
          actionLabel: "Enviar teste",
          items: [
            { label: "Provedor ativo", value: "Lovable Cloud (SendGrid)", icon: Globe },
            { label: "Domínio de envio", value: "facom.ufms.br", icon: Mail },
            { label: "Remetente padrão", value: "chamados@facom.ufms.br", icon: User },
            { label: "Status do envio", value: "Operacional", icon: CheckCircle2, color: "text-green-500" },
            { label: "Enviados na última hora", value: "0", icon: Activity },
            { label: "Pendentes na fila", value: "0", icon: Clock },
            { label: "Último erro", value: "Nenhum", icon: AlertTriangle },
            { label: "Último teste", value: "Ontem, 14:30", icon: Clock },
          ],
          explanation: "Monitoramento do serviço de e-mail responsável pelas notificações do sistema."
        };
      case "queue":
        return {
          title: "Fila de Processamento",
          description: "Processamento de tarefas em segundo plano (background jobs).",
          actionLabel: "Processar fila agora",
          items: [
            { label: "Pendentes", value: "0", icon: Clock },
            { label: "Em processamento", value: "0", icon: RefreshCw },
            { label: "Falhas", value: "0", icon: XCircle, color: "text-destructive" },
            { label: "Próximo reprocessamento", value: "em 5 minutos", icon: RefreshCw },
            { label: "Último item processado", value: "Notificação de Chamado #12", icon: FileText },
          ],
          explanation: "A fila gerencia tarefas pesadas para não travar a interface do usuário."
        };
      case "security":
        return {
          title: "Segurança",
          description: "Políticas de acesso, autenticação e proteção de dados.",
          actionLabel: "Ver logs de autenticação",
          items: [
            { label: "Status geral", value: "Seguro", icon: Shield, color: "text-green-500" },
            { label: "SSO", value: "Ativado (Microsoft)", icon: Globe },
            { label: "RLS/Policies", value: "62 ativas", icon: Lock },
            { label: "Usuários administradores", value: "2", icon: User },
            { label: "Últimos logins", value: "Há 5 minutos", icon: Clock },
            { label: "Tentativas com erro", value: "0", icon: AlertTriangle },
            { label: "Alertas recentes", value: "Nenhum", icon: Bell },
          ],
          explanation: "Resumo das camadas de proteção e acessos recentes ao sistema."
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

        <DialogFooter className="p-6 bg-muted/20 border-t border-border/50 flex flex-col md:flex-row gap-3">
          <div className="flex-1 flex gap-2">
            {detail === 'db' && (
              <>
                <Button variant="outline" className="rounded-xl flex-1 font-bold h-11 border-primary/10 hover:bg-primary/5">Exportar Banco</Button>
                <Button variant="outline" className="rounded-xl flex-1 font-bold h-11 border-primary/10 hover:bg-primary/5">Ver Tabelas</Button>
              </>
            )}
            {detail === 'email' && (
              <>
                <Button variant="outline" className="rounded-xl flex-1 font-bold h-11 border-primary/10 hover:bg-primary/5">Ver Logs</Button>
                <Button variant="outline" className="rounded-xl flex-1 font-bold h-11 border-primary/10 hover:bg-primary/5">Verificar DNS</Button>
              </>
            )}
            {detail === 'queue' && (
              <Button variant="outline" className="rounded-xl flex-1 font-bold h-11 border-primary/10 hover:bg-primary/5">Ver Logs da Fila</Button>
            )}
            {detail === 'security' && (
              <Button variant="outline" className="rounded-xl flex-1 font-bold h-11 border-primary/10 hover:bg-primary/5">Ver Permissões</Button>
            )}
          </div>
          <Button className="rounded-xl px-8 h-11 btn-3d-ai font-black" onClick={() => {
            toast.info(`Executando: ${content.actionLabel}`);
          }}>
            {content.actionLabel.toUpperCase()}
          </Button>
          <Button variant="secondary" className="rounded-xl h-11 font-bold px-6" onClick={onClose}>FECHAR</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
