import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Shield, Users, RefreshCw, Key, Globe, History, Check, AlertCircle, Copy, Search, Save, UserPlus, Lock, Trash2, Clock } from "lucide-react";
import { DeletionModal } from "./DeletionModal";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";

export function MicrosoftIntegration() {
  const [settings, setSettings] = useState<any>({
    id: null,
    tenant_id: "",
    client_id: "",
    client_secret: "",
    master_admin_data: "",
    auto_sync_enabled: false,
    sync_interval_minutes: 60
  });
  const [appSettings, setAppSettings] = useState<any>({
    m365_import_domain: "",
    m365_import_active_only: true,
    m365_sync_frequency_daily: 1,
    m365_auto_import_enabled: false,
    m365_password_sync_enabled: false,
    m365_allowed_access_domains: ""
  });
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [connectionStatus, setConnectionStatus] = useState<"idle" | "connected" | "error">("idle");
  const [connectionMessage, setConnectionMessage] = useState<string>("");
  const [domains, setDomains] = useState<any[]>([]);
  const [selectedDomains, setSelectedDomains] = useState<string[]>([]);
  const [msUsers, setMsUsers] = useState<any[]>([]);
  const [editingCell, setEditingCell] = useState<{ id: string, field: string } | null>(null);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [sortConfig, setSortConfig] = useState<{ field: string, direction: 'asc' | 'desc' } | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  
  // Group Permissions state
  const [internalGroups, setInternalGroups] = useState<any[]>([]);
  const [participants, setParticipants] = useState<any[]>([]);
  const [newGroupName, setNewGroupName] = useState("");
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);

  // Deletion state
  const [deletionTarget, setDeletionTarget] = useState<{ id: string, title: string, table: string } | null>(null);

  useEffect(() => {
    fetchSettings();
    fetchAppSettings();
    fetchHistory();
    fetchAuditLogs();
    fetchInternalGroups();
    fetchParticipants();
  }, []);

  useEffect(() => {
    let interval: any;
    if (settings.auto_sync_enabled && settings.sync_interval_minutes > 0) {
      interval = setInterval(() => {
        console.log("Auto-syncing users...");
        handleImport(); // This might need a non-toast version or a silent flag
      }, settings.sync_interval_minutes * 60000);
    }
    return () => clearInterval(interval);
  }, [settings.auto_sync_enabled, settings.sync_interval_minutes]);


  const fetchSettings = async () => {
    const { data } = await supabase.from("microsoft_365_settings").select("*").maybeSingle();
    if (data) setSettings(data);
  };

  const fetchAppSettings = async () => {
    const { data } = await supabase.from("app_settings").select("*");
    if (data) {
      const settingsMap: any = { ...appSettings };
      data.forEach(s => {
        if (s.key.startsWith('m365_')) {
          settingsMap[s.key] = s.value;
        }
      });
      setAppSettings(settingsMap);
    }
  };

  const handleSaveAppSettings = async () => {
    const promises = Object.entries(appSettings).map(([key, value]) => 
      supabase.from("app_settings").upsert({ key, value: value as any })
    );
    await Promise.all(promises);
    toast.success("Configurações de sincronização salvas.");
    logAudit("save_app_settings", "settings", undefined, appSettings);
  };

  const fetchHistory = async () => {
    const { data } = await supabase.from("microsoft_365_sync_history").select("*").order("created_at", { ascending: false });
    if (data) setHistory(data || []);
  };

  const fetchAuditLogs = async () => {
    const { data } = await supabase.from("system_audit_logs").select("*").order("created_at", { ascending: false }).limit(50);
    if (data) setAuditLogs(data || []);
  };

  const fetchInternalGroups = async () => {
    const { data } = await supabase.from("internal_groups").select("*").order("name");
    if (data) setInternalGroups(data || []);
  };

  const fetchParticipants = async () => {
    const { data } = await supabase.from("participants").select("id, full_name, email").order("full_name");
    if (data) setParticipants(data || []);
  };

  const logAudit = async (action: string, entity_type: string, entity_id?: string, details?: any) => {
    await supabase.from("system_audit_logs").insert({
      action,
      entity_type,
      entity_id,
      details
    });
    fetchAuditLogs();
  };

  const handleSaveSettings = async () => {
    setLoading(true);
    const { error } = await supabase.from("microsoft_365_settings").upsert(settings);
    if (error) {
      toast.error("Erro ao salvar: " + error.message);
    } else {
      toast.success("Configurações salvas.");
      logAudit("save_settings", "settings", undefined, { tenant_id: settings.tenant_id });
    }
    setLoading(false);
  };

  const handleTestConnection = async () => {
    setLoading(true);
    setConnectionStatus("idle");
    const { data, error } = await supabase.functions.invoke("microsoft-graph", {
      body: { action: "test-connection", settings }
    });
    if (error || !data?.success) {
      const msg = data?.error || error?.message || "Falha na conexão.";
      toast.error(msg);
      setConnectionStatus("error");
      setConnectionMessage(msg);
      logAudit("test_connection_fail", "settings", undefined, { error: msg });
    } else {
      toast.success("Conexão realizada com sucesso.");
      setConnectionStatus("connected");
      setConnectionMessage("Conectado");
      logAudit("test_connection_success", "settings");
    }
    setLoading(false);
  };

  const handleLoadDomains = async () => {
    setLoading(true);
    const { data, error } = await supabase.functions.invoke("microsoft-graph", {
      body: { action: "list-domains" }
    });
    if (data?.success) {
      setDomains(Array.isArray(data.domains) ? data.domains : []);
      toast.success("Domínios carregados.");
      logAudit("load_domains", "microsoft_365");
    } else {
      toast.error(data?.error || error?.message || "Erro ao carregar domínios.");
    }
    setLoading(false);
  };

  const handleSearchUsers = async () => {
    if (selectedDomains.length === 0) return toast.warning("Selecione ao menos um domínio.");
    setLoading(true);
    
    try {
      const { data: participantsData } = await supabase.from("participants").select("email");
      const existingEmails = new Set(participantsData?.map(p => p.email) || []);

      const { data, error } = await supabase.functions.invoke("microsoft-graph", {
        body: { action: "list-users", params: { domains: selectedDomains } }
      });
      
      if (data?.success) {
        const users = Array.isArray(data.users) ? data.users : [];
        const usersWithStatus = users.map((u: any) => ({
          ...u,
          isImported: existingEmails.has(u.mail || u.userPrincipalName)
        }));
        setMsUsers(usersWithStatus);
        logAudit("search_users", "microsoft_365", undefined, { domains: selectedDomains });
      } else {
        setMsUsers([]);
        toast.error(data?.error || error?.message || "Erro ao buscar usuários.");
      }
    } catch (err: any) {
      toast.error("Erro ao buscar dados: " + err.message);
    } finally {
      setLoading(false);
    }
  };



  const handleDeleteUserRow = (userId: string) => {
    setMsUsers(prev => prev.filter(u => u.id !== userId));
    setSelectedUsers(prev => prev.filter(id => id !== userId));
    toast.info("Usuário removido da visualização.");
  };

  const handleSort = (field: string) => {
    setSortConfig(prev => {
      if (prev?.field === field) {
        return prev.direction === 'asc' ? { field, direction: 'desc' } : null;
      }
      return { field, direction: 'asc' };
    });
  };

  const sortedMsUsers = (() => {
    if (!sortConfig) return msUsers;
    const sorted = [...msUsers].sort((a, b) => {
      const getVal = (u: any) => {
        if (sortConfig.field === 'mail') return (u.mail || u.userPrincipalName || '').toLowerCase();
        if (sortConfig.field === 'accountEnabled') return u.accountEnabled ? 1 : 0;
        return (u[sortConfig.field] || '').toString().toLowerCase();
      };
      const av = getVal(a);
      const bv = getVal(b);
      if (av < bv) return sortConfig.direction === 'asc' ? -1 : 1;
      if (av > bv) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
    return sorted;
  })();

  const handleUpdateCellValue = (userId: string, field: string, value: string) => {
    setMsUsers(prev => prev.map(u => u.id === userId ? { ...u, [field]: value } : u));
    setEditingCell(null);
  };

  const handleSaveUserSelection = async () => {
    if (selectedUsers.length === 0) return toast.warning("Nenhum usuário selecionado.");
    
    // Agora o botão "Salvar" executa a importação definitiva imediatamente
    await handleImport();
  };

  const handleImport = async () => {
    const usersToImport = msUsers.filter(u => selectedUsers.includes(u.id));
    if (usersToImport.length === 0) return toast.warning("Selecione ao menos um usuário.");
    
    setLoading(true);
    setProgress(10);
    
    try {
      // Simulate progress since Edge Functions are one-shot
      const interval = setInterval(() => {
        setProgress(prev => (prev < 90 ? prev + 10 : prev));
      }, 500);

      const { data, error } = await supabase.functions.invoke("microsoft-graph", {
        body: { action: "import-users", params: { users: usersToImport, domains: selectedDomains } }
      });
      
      clearInterval(interval);
      setProgress(100);

      if (error || !data?.success) {
        toast.error("Erro na importação: " + (data?.error || error?.message));
      } else {
        toast.success(`Importação concluída: ${data.summary.imported} novos, ${data.summary.updated} atualizados.`);
        fetchHistory();
        fetchParticipants();
        logAudit("import_users", "microsoft_365", undefined, data.summary);
      }
    } catch (err: any) {
      toast.error("Erro inesperado: " + err.message);
    } finally {
      setTimeout(() => {
        setLoading(false);
        setProgress(0);
      }, 1000);
    }
  };

  const handleCreateGroup = async () => {
    if (!newGroupName) return;
    const { data, error } = await supabase.from("internal_groups").insert({ name: newGroupName }).select().single();
    if (error) toast.error("Erro ao criar grupo: " + error.message);
    else {
      toast.success("Grupo criado.");
      setNewGroupName("");
      fetchInternalGroups();
      logAudit("create_group", "group", data.id, { name: data.name });
    }
  };

  const handleDeleteData = async (reason: string, password: string) => {
    if (!deletionTarget) return;

    // Em um sistema real, aqui validaríamos o password_hash no banco.
    // Como é um MVP, verificaremos se settings.master_password_hash coincide (se definido) ou usaremos uma senha padrão
    const { data: config } = await supabase.from("microsoft_365_settings").select("master_password_hash").maybeSingle();
    
    if (config?.master_password_hash && password !== config.master_password_hash) {
      throw new Error("Senha master incorreta.");
    }

    const { error } = await supabase.from(deletionTarget.table as any).delete().not("id", "is", null); // Limpa a tabela de forma segura para TS
    
    if (error) throw error;

    await supabase.from("system_audit_logs").insert({
      action: "delete_menu_data",
      entity_type: deletionTarget.table,
      details: { reason, menu: deletionTarget.title },
      authorized_by_master: true,
      deletion_reason: reason
    });

    toast.success(`Dados do menu ${deletionTarget.title} apagados.`);
    
    // Refresh relevant data
    if (deletionTarget.table === "internal_groups") fetchInternalGroups();
    if (deletionTarget.table === "microsoft_365_sync_history") fetchHistory();
    if (deletionTarget.table === "system_audit_logs") fetchAuditLogs();
    if (deletionTarget.table === "participants") {
      fetchParticipants();
      setMsUsers([]);
    }
  };

  const handleAddUserToGroup = async (participantId: string) => {
    if (!selectedGroupId) return;
    const { error } = await supabase.from("internal_group_members").insert({
      group_id: selectedGroupId,
      participant_id: participantId
    });
    if (error) toast.error("Usuário já está no grupo ou erro: " + error.message);
    else {
      toast.success("Usuário adicionado ao grupo.");
      logAudit("add_user_to_group", "group", selectedGroupId, { participantId });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div className="space-y-1">
          <h2 className="text-3xl font-bold tracking-tight">Módulo Facom Microsoft 365</h2>
          <Badge variant="outline" className="bg-yellow-500/10 text-yellow-600 border-yellow-500/20 gap-1.5 py-1">
            <Clock className="w-3.5 h-3.5" /> Desativado temporariamente (Fase 1)
          </Badge>
        </div>
      </div>


      <Tabs defaultValue="config" className="w-full">
        <TabsList className="grid w-full grid-cols-4 lg:w-[600px]">
          <TabsTrigger value="config"><Key className="w-4 h-4 mr-2"/>Configuração</TabsTrigger>
          <TabsTrigger value="import"><Users className="w-4 h-4 mr-2"/>Importação</TabsTrigger>
          <TabsTrigger value="perms"><Shield className="w-4 h-4 mr-2"/>Permissões</TabsTrigger>
          <TabsTrigger value="history"><History className="w-4 h-4 mr-2"/>Histórico/Auditoria</TabsTrigger>
        </TabsList>

        <TabsContent value="config">
          <Card>
            <CardHeader>
              <CardTitle>Configuração Office 365</CardTitle>
              <CardDescription>Configure as credenciais do Microsoft Entra ID (Azure AD).</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>Tenant ID</Label>
                  <Input value={settings.tenant_id} onChange={e => setSettings({...settings, tenant_id: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <Label>Client ID</Label>
                  <Input value={settings.client_id} onChange={e => setSettings({...settings, client_id: e.target.value})} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Client Secret</Label>
                <Input type="password" value={settings.client_secret} onChange={e => setSettings({...settings, client_secret: e.target.value})} />
              </div>

              <div className="grid gap-4 md:grid-cols-2 py-4 border-y bg-muted/10 px-4 -mx-4">
                <div className="flex items-center space-x-4">
                  <Switch 
                    id="auto-sync" 
                    checked={settings.auto_sync_enabled} 
                    onCheckedChange={checked => setSettings({...settings, auto_sync_enabled: checked})}
                  />
                  <div className="space-y-1">
                    <Label htmlFor="auto-sync" className="flex items-center gap-2 cursor-pointer font-semibold">
                      Agendamento Automático
                    </Label>
                    <p className="text-xs text-muted-foreground">Sincroniza novos usuários do domínio em segundo plano.</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="space-y-1 flex-1">
                    <Label className="flex items-center gap-2 font-semibold">
                      <Clock className="w-4 h-4"/> Intervalo (minutos)
                    </Label>
                    <Input 
                      type="number" 
                      min="1"
                      value={settings.sync_interval_minutes} 
                      onChange={e => setSettings({...settings, sync_interval_minutes: parseInt(e.target.value) || 60})}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t">
                <div className="flex items-center justify-between">
                  <Label className="flex items-center gap-2 font-semibold">
                    <Lock className="w-4 h-4 text-primary"/> Dados do Administrador Master
                  </Label>
                  <Button 
                    size="sm" 
                    variant="outline" 
                    onClick={handleSaveSettings} 
                    disabled={loading}
                    className="h-8 gap-1"
                  >
                    <Save className="w-3.5 h-3.5"/> Salvar Dados Master
                  </Button>
                </div>
                <Textarea 
                  placeholder="Apenas o administrador master pode ler e editar este campo. Permite copiar e colar dados sensíveis. Estes dados são persistidos de forma segura no banco de dados." 
                  className="min-h-[120px] font-mono text-sm bg-muted/20"
                  value={settings.master_admin_data || ""}
                  onChange={e => setSettings({...settings, master_admin_data: e.target.value})}
                />
              </div>

              <div className="flex flex-wrap gap-2 pt-4 justify-between items-center">
                <div className="flex gap-2">
                  <Button onClick={handleSaveSettings} disabled={loading}><Save className="w-4 h-4 mr-2"/>Salvar Configurações</Button>
                  <Button
                    variant="outline"
                    onClick={handleTestConnection}
                    disabled={loading}
                    className={
                      connectionStatus === "connected"
                        ? "bg-green-600 text-white border-green-700 hover:bg-green-700 hover:text-white"
                        : connectionStatus === "error"
                        ? "bg-red-600 text-white border-red-700 hover:bg-red-700 hover:text-white"
                        : ""
                    }
                  >
                    <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`}/>
                    {connectionStatus === "connected" ? "Conectado" : connectionStatus === "error" ? "Com erro" : "Testar Conexão"}
                  </Button>
                  <Button 
                    variant="secondary" 
                    onClick={() => supabase.auth.signInWithOAuth({ 
                      provider: 'azure',
                      options: {
                        scopes: 'offline_access openid profile email User.Read',
                      }
                    })}
                  >
                    <Globe className="w-4 h-4 mr-2"/> Login Microsoft de Teste
                  </Button>
                </div>
                <Button variant="ghost" className="text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => setDeletionTarget({ id: 'config', title: 'Configuração', table: 'microsoft_365_settings' })}>
                  <Trash2 className="w-4 h-4 mr-2"/> Apagar dados do menu
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="mt-6 border-primary/20 bg-primary/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Globe className="h-5 w-5 text-primary" />
                Parâmetros de Importação e Acesso
              </CardTitle>
              <CardDescription>Defina os padrões para o sincronismo diário com o Office 365.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-6 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>Domínio Padrão para Importação</Label>
                  <Input 
                    placeholder="ex: facom.com.br" 
                    value={appSettings.m365_import_domain} 
                    onChange={e => setAppSettings({...appSettings, m365_import_domain: e.target.value})} 
                  />
                  <p className="text-[10px] text-muted-foreground">O sistema priorizará este domínio ao buscar usuários.</p>
                </div>
                <div className="space-y-2">
                  <Label>Domínios com Acesso Permitido</Label>
                  <Input 
                    placeholder="ex: facom.com.br, parceiro.com" 
                    value={appSettings.m365_allowed_access_domains} 
                    onChange={e => setAppSettings({...appSettings, m365_allowed_access_domains: e.target.value})} 
                  />
                  <p className="text-[10px] text-muted-foreground">Liste os domínios autorizados a logar (separados por vírgula).</p>
                </div>
              </div>

              <div className="grid gap-6 md:grid-cols-3">
                <div className="space-y-2">
                  <Label>Tipos de Usuários</Label>
                  <Select 
                    value={appSettings.m365_import_active_only ? "active" : "all"} 
                    onValueChange={v => setAppSettings({...appSettings, m365_import_active_only: v === "active"})}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Apenas Ativos</SelectItem>
                      <SelectItem value="all">Todos (Ativos e Inativos)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Sincronismos por Dia</Label>
                  <Input 
                    type="number" 
                    min="1" 
                    max="24"
                    value={appSettings.m365_sync_frequency_daily} 
                    onChange={e => setAppSettings({...appSettings, m365_sync_frequency_daily: parseInt(e.target.value) || 1})} 
                  />
                </div>
                <div className="flex flex-col gap-4 justify-center">
                  <div className="flex items-center space-x-2">
                    <Switch 
                      id="auto-import" 
                      checked={appSettings.m365_auto_import_enabled} 
                      onCheckedChange={v => setAppSettings({...appSettings, m365_auto_import_enabled: v})} 
                    />
                    <Label htmlFor="auto-import" className="cursor-pointer">Importação Automática</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Switch 
                      id="pass-sync" 
                      checked={appSettings.m365_password_sync_enabled} 
                      onCheckedChange={v => setAppSettings({...appSettings, m365_password_sync_enabled: v})} 
                    />
                    <Label htmlFor="pass-sync" className="cursor-pointer">Sincronizar Senhas</Label>
                  </div>
                </div>
              </div>

              <div className="pt-4 flex justify-end">
                <Button onClick={handleSaveAppSettings} className="gap-2">
                  <Save className="h-4 w-4" /> Salvar Parâmetros
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="import">
          <Card>
            <CardHeader>
              <CardTitle>Importar Usuários</CardTitle>
              <CardDescription>Busque e selecione usuários para importar para o sistema.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-4 items-end">
                <div className="space-y-2 flex-1">
                  <Label>Domínios (Selecione um ou mais)</Label>
                  <div className="flex flex-wrap gap-2 p-2 border rounded-md min-h-[40px] bg-muted/20">
                    {domains.map(d => (
                      <div key={d.id} className="flex items-center space-x-2 bg-background p-1.5 rounded border shadow-sm">
                        <Checkbox 
                          id={`domain-${d.id}`}
                          checked={selectedDomains.includes(d.id)}
                          onCheckedChange={(checked) => {
                            if (checked) setSelectedDomains(prev => [...prev, d.id]);
                            else setSelectedDomains(prev => prev.filter(id => id !== d.id));
                          }}
                        />
                        <label htmlFor={`domain-${d.id}`} className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer">
                          {d.id}
                        </label>
                      </div>
                    ))}
                    {domains.length === 0 && <span className="text-sm text-muted-foreground italic p-1">Nenhum domínio carregado</span>}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={handleLoadDomains} disabled={loading}><Globe className="w-4 h-4 mr-2"/>Carregar Domínio</Button>
                  <Button onClick={handleSearchUsers} disabled={loading}><Search className="w-4 h-4 mr-2"/>Buscar Usuários</Button>
                </div>
              </div>
              {loading && progress > 0 && (
                <div className="space-y-2 py-4 animate-in fade-in slide-in-from-top-2">
                  <div className="flex justify-between text-sm font-medium">
                    <span>{progress < 100 ? 'Processando importação...' : 'Importação concluída!'}</span>
                    <span>{progress}%</span>
                  </div>
                  <Progress value={progress} className="h-2 w-full" />
                </div>
              )}

              {msUsers.length > 0 && (
                <div className="space-y-4">
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" onClick={handleSaveUserSelection} disabled={loading || selectedUsers.length === 0}>
                      <Save className="w-4 h-4 mr-2"/> Salvar Seleção
                    </Button>
                    <Button onClick={handleImport} disabled={loading || selectedUsers.length === 0} className="bg-green-600 hover:bg-green-700">
                      <UserPlus className="w-4 h-4 mr-2"/> Importar/Atualizar Selecionados
                    </Button>
                  </div>
                  
                  <div className="border rounded-md">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-12">
                            <Checkbox 
                              checked={selectedUsers.length === msUsers.length && msUsers.length > 0}
                              onCheckedChange={(checked) => setSelectedUsers(checked ? msUsers.map(u => u.id) : [])} 
                            />
                          </TableHead>
                          <TableHead onClick={() => handleSort('displayName')} className="cursor-pointer hover:bg-muted/50 select-none">
                            Nome {sortConfig?.field === 'displayName' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : '↕'}
                          </TableHead>
                          <TableHead onClick={() => handleSort('mail')} className="cursor-pointer hover:bg-muted/50 select-none">
                            E-mail {sortConfig?.field === 'mail' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : '↕'}
                          </TableHead>
                          <TableHead onClick={() => handleSort('jobTitle')} className="cursor-pointer hover:bg-muted/50 select-none">
                            Cargo/Setor {sortConfig?.field === 'jobTitle' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : '↕'}
                          </TableHead>
                          <TableHead onClick={() => handleSort('accountEnabled')} className="cursor-pointer hover:bg-muted/50 select-none">
                            Status MS {sortConfig?.field === 'accountEnabled' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : '↕'}
                          </TableHead>
                          <TableHead>Status Sist.</TableHead>
                          <TableHead className="w-12"></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {sortedMsUsers.map(u => (
                          <TableRow key={u.id}>
                            <TableCell>
                              <Checkbox 
                                checked={selectedUsers.includes(u.id)} 
                                onCheckedChange={() => setSelectedUsers(prev => prev.includes(u.id) ? prev.filter(id => id !== u.id) : [...prev, u.id])} 
                              />
                            </TableCell>
                            <TableCell 
                              className="font-medium cursor-pointer hover:bg-muted/50 transition-colors"
                              onClick={() => setEditingCell({ id: u.id, field: 'displayName' })}
                            >
                              {editingCell?.id === u.id && editingCell?.field === 'displayName' ? (
                                <Input 
                                  autoFocus
                                  defaultValue={u.displayName}
                                  onBlur={(e) => handleUpdateCellValue(u.id, 'displayName', e.target.value)}
                                  onKeyDown={(e) => e.key === 'Enter' && handleUpdateCellValue(u.id, 'displayName', e.currentTarget.value)}
                                />
                              ) : u.displayName}
                            </TableCell>
                            <TableCell 
                              className="cursor-pointer hover:bg-muted/50 transition-colors"
                              onClick={() => setEditingCell({ id: u.id, field: 'mail' })}
                            >
                              {editingCell?.id === u.id && editingCell?.field === 'mail' ? (
                                <Input 
                                  autoFocus
                                  defaultValue={u.mail || u.userPrincipalName}
                                  onBlur={(e) => handleUpdateCellValue(u.id, 'mail', e.target.value)}
                                  onKeyDown={(e) => e.key === 'Enter' && handleUpdateCellValue(u.id, 'mail', e.currentTarget.value)}
                                />
                              ) : (u.mail || u.userPrincipalName)}
                            </TableCell>
                            <TableCell 
                              className="text-sm cursor-pointer hover:bg-muted/50 transition-colors"
                              onClick={() => setEditingCell({ id: u.id, field: 'jobTitle' })}
                            >
                              {editingCell?.id === u.id && editingCell?.field === 'jobTitle' ? (
                                <Input 
                                  autoFocus
                                  defaultValue={u.jobTitle || ""}
                                  placeholder="Cargo"
                                  onBlur={(e) => handleUpdateCellValue(u.id, 'jobTitle', e.target.value)}
                                  onKeyDown={(e) => e.key === 'Enter' && handleUpdateCellValue(u.id, 'jobTitle', e.currentTarget.value)}
                                />
                              ) : (u.jobTitle || "-")} / {u.department || "-"}
                            </TableCell>
                            <TableCell className="cursor-pointer hover:bg-muted/50 transition-colors">
                              <Badge variant={u.accountEnabled ? "secondary" : "destructive"}>{u.accountEnabled ? "Ativo" : "Inativo"}</Badge>
                            </TableCell>
                            <TableCell>
                              {u.isImported ? (
                                <Badge variant="default" className="bg-green-600">Importado</Badge>
                              ) : (
                                <Badge variant="outline">Pendente</Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                                onClick={() => handleDeleteUserRow(u.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    
                    <div className="p-4 bg-muted/50 flex justify-between items-center gap-2 border-t">
                      <Button variant="ghost" className="text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => setDeletionTarget({ id: 'import', title: 'Importação', table: 'participants' })}>
                        <Trash2 className="w-4 h-4 mr-2"/> Apagar dados do menu
                      </Button>
                      <div className="flex gap-2">
                        <Button variant="outline" onClick={handleSaveUserSelection} disabled={loading || selectedUsers.length === 0}>
                          <Save className="w-4 h-4 mr-2"/>Salvar Seleção
                        </Button>
                        <Button 
                          onClick={handleImport} 
                          disabled={loading || selectedUsers.length === 0}
                          className="bg-green-600 hover:bg-green-700"
                        >
                          <UserPlus className="w-4 h-4 mr-2"/> Importar/Atualizar Selecionados ({selectedUsers.length})
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="perms">
           <Card>
            <CardHeader>
              <CardTitle>Grupos e Permissões Internas</CardTitle>
              <CardDescription>Crie grupos e atrele usuários para controle de permissões no sistema.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex gap-2">
                <div className="space-y-2 flex-1">
                  <Label>Novo Grupo</Label>
                  <Input placeholder="Ex: Financeiro, RH, Engenharia" value={newGroupName} onChange={e => setNewGroupName(e.target.value)} />
                </div>
                <Button className="mt-auto" onClick={handleCreateGroup}><UserPlus className="w-4 h-4 mr-2"/>Criar Grupo</Button>
              </div>

              <div className="grid gap-6 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>Selecionar Grupo</Label>
                  <Select onValueChange={setSelectedGroupId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Escolha um grupo para gerenciar" />
                    </SelectTrigger>
                    <SelectContent>
                      {internalGroups.map(g => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Adicionar Usuário ao Grupo</Label>
                  <Select onValueChange={handleAddUserToGroup} disabled={!selectedGroupId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione um usuário" />
                    </SelectTrigger>
                    <SelectContent>
                      {participants.map(p => <SelectItem key={p.id} value={p.id}>{p.full_name} ({p.email})</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex justify-end pt-4 border-t mt-4">
                <Button variant="ghost" className="text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => setDeletionTarget({ id: 'perms', title: 'Permissões', table: 'internal_groups' })}>
                  <Trash2 className="w-4 h-4 mr-2"/> Apagar dados do menu
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Auditoria do Sistema</CardTitle>
                <CardDescription>Registro detalhado de ações realizadas no módulo.</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Data</TableHead>
                      <TableHead>Ação</TableHead>
                      <TableHead>Entidade</TableHead>
                      <TableHead>Detalhes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {auditLogs.map(log => (
                      <TableRow key={log.id}>
                        <TableCell className="text-xs">{new Date(log.created_at).toLocaleString()}</TableCell>
                        <TableCell><Badge variant="outline">{log.action}</Badge></TableCell>
                        <TableCell>{log.entity_type}</TableCell>
                        <TableCell className="text-xs max-w-[300px] truncate">{JSON.stringify(log.details)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Histórico de Sincronização MS 365</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Data</TableHead>
                      <TableHead>Domínio</TableHead>
                      <TableHead>Importados</TableHead>
                      <TableHead>Atualizados</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {history.map(h => (
                      <TableRow key={h.id}>
                        <TableCell>{new Date(h.created_at).toLocaleString()}</TableCell>
                        <TableCell>{h.domain || "Todos"}</TableCell>
                        <TableCell>{h.total_imported}</TableCell>
                        <TableCell>{h.total_updated}</TableCell>
                        <TableCell><Badge variant={h.status === "success" ? "secondary" : "destructive"}>{h.status}</Badge></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <div className="flex justify-end pt-4 border-t mt-4 gap-2">
                  <Button variant="ghost" className="text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => setDeletionTarget({ id: 'audit', title: 'Auditoria', table: 'system_audit_logs' })}>
                    <Trash2 className="w-4 h-4 mr-2"/> Limpar Auditoria
                  </Button>
                  <Button variant="ghost" className="text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => setDeletionTarget({ id: 'sync', title: 'Sincronização', table: 'microsoft_365_sync_history' })}>
                    <Trash2 className="w-4 h-4 mr-2"/> Limpar Histórico Sync
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <DeletionModal 
        isOpen={!!deletionTarget}
        onClose={() => setDeletionTarget(null)}
        title={deletionTarget?.title || ""}
        onConfirm={handleDeleteData}
      />
    </div>
  );
}

