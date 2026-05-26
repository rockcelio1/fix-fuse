import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Shield, Users, RefreshCw, Key, Globe, History, Check, AlertCircle, Copy, Search } from "lucide-react";

export function MicrosoftIntegration() {
  const [settings, setSettings] = useState({
    tenant_id: "4239dd58-b43f-4ce6-b683-427b5122c559",
    client_id: "29a88513-fc9b-49af-a9f1-b1159e5a7000",
    client_secret: "GERAR_UM_SECRET_NOVO"
  });
  const [loading, setLoading] = useState(false);
  const [domains, setDomains] = useState<any[]>([]);
  const [selectedDomain, setSelectedDomain] = useState("");
  const [msUsers, setMsUsers] = useState<any[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [history, setHistory] = useState<any[]>([]);

  useEffect(() => {
    fetchSettings();
    fetchHistory();
  }, []);

  const fetchSettings = async () => {
    const { data } = await supabase.from("microsoft_365_settings").select("*").single();
    if (data) setSettings(data);
  };

  const fetchHistory = async () => {
    const { data } = await supabase.from("microsoft_365_sync_history").select("*").order("created_at", { ascending: false });
    if (data) setHistory(data);
  };

  const handleSaveSettings = async () => {
    setLoading(true);
    const { error } = await supabase.from("microsoft_365_settings").upsert(settings);
    if (error) toast.error("Erro ao salvar: " + error.message);
    else toast.success("Configurações salvas.");
    setLoading(false);
  };

  const handleTestConnection = async () => {
    setLoading(true);
    const { data, error } = await supabase.functions.invoke("microsoft-graph", {
      body: { action: "test-connection", settings }
    });
    if (error || !data.success) toast.error(data?.error || "Falha na conexão.");
    else toast.success("Conexão realizada com sucesso.");
    setLoading(false);
  };

  const handleLoadDomains = async () => {
    setLoading(true);
    const { data, error } = await supabase.functions.invoke("microsoft-graph", {
      body: { action: "list-domains" }
    });
    if (data?.success) setDomains(data.domains);
    else toast.error("Erro ao carregar domínios.");
    setLoading(false);
  };

  const handleSearchUsers = async () => {
    setLoading(true);
    const { data, error } = await supabase.functions.invoke("microsoft-graph", {
      body: { action: "list-users", params: { domain: selectedDomain } }
    });
    if (data?.success) setMsUsers(data.users);
    else toast.error("Erro ao buscar usuários.");
    setLoading(false);
  };

  const handleImport = async () => {
    const usersToImport = msUsers.filter(u => selectedUsers.includes(u.id));
    if (usersToImport.length === 0) return toast.warning("Selecione ao menos um usuário.");
    
    setLoading(true);
    const { data } = await supabase.functions.invoke("microsoft-graph", {
      body: { action: "import-users", params: { users: usersToImport, domain: selectedDomain } }
    });
    if (data?.success) {
      toast.success(`Importação concluída: ${data.summary.imported} novos, ${data.summary.updated} atualizados.`);
      fetchHistory();
    }
    setLoading(false);
  };

  const copyEnv = () => {
    const env = `MICROSOFT_TENANT_ID=${settings.tenant_id}\nMICROSOFT_CLIENT_ID=${settings.client_id}\nMICROSOFT_CLIENT_SECRET=${settings.client_secret}\nMICROSOFT_GRAPH_USERS_ENDPOINT=https://graph.microsoft.com/v1.0/users?$select=id,displayName,mail,userPrincipalName,mobilePhone,businessPhones,jobTitle,department,officeLocation,accountEnabled`;
    navigator.clipboard.writeText(env);
    toast.success("Configuração .env copiada!");
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-3xl font-bold tracking-tight">Módulo Facom Microsoft 365</h2>
      </div>

      <Tabs defaultValue="config" className="w-full">
        <TabsList className="grid w-full grid-cols-4 lg:w-[600px]">
          <TabsTrigger value="config"><Key className="w-4 h-4 mr-2"/>Configuração</TabsTrigger>
          <TabsTrigger value="import"><Users className="w-4 h-4 mr-2"/>Importação</TabsTrigger>
          <TabsTrigger value="perms"><Shield className="w-4 h-4 mr-2"/>Permissões</TabsTrigger>
          <TabsTrigger value="history"><History className="w-4 h-4 mr-2"/>Histórico</TabsTrigger>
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
                <div className="flex gap-2">
                  <Input type="password" value={settings.client_secret} onChange={e => setSettings({...settings, client_secret: e.target.value})} />
                  <Button variant="outline">Alterar Secret</Button>
                </div>
              </div>

              <div className="bg-muted p-4 rounded-lg text-sm border">
                <p className="font-semibold mb-1 flex items-center gap-2"><AlertCircle className="w-4 h-4"/> Nota Importante</p>
                O PowerShell foi usado apenas para gerar a configuração inicial no Microsoft Entra. Dentro da aplicação web, a integração deve ser feita diretamente pelo backend usando Microsoft Graph API.
              </div>

              <div className="flex flex-wrap gap-2 pt-4">
                <Button onClick={handleSaveSettings} disabled={loading}><Check className="w-4 h-4 mr-2"/>Salvar Configuração</Button>
                <Button variant="outline" onClick={handleTestConnection} disabled={loading}><RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`}/>Testar Conexão</Button>
                <Button variant="outline" onClick={copyEnv}><Copy className="w-4 h-4 mr-2"/>Copiar .env</Button>
                <Button variant="secondary">Login Microsoft de Teste</Button>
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
                  <Label>Domínio</Label>
                  <Select onValueChange={setSelectedDomain} value={selectedDomain}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione um domínio" />
                    </SelectTrigger>
                    <SelectContent>
                      {domains.map(d => <SelectItem key={d.id} value={d.id}>{d.id}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <Button variant="outline" onClick={handleLoadDomains} disabled={loading}><Globe className="w-4 h-4 mr-2"/>Carregar Domínios</Button>
                <Button onClick={handleSearchUsers} disabled={loading}><Search className="w-4 h-4 mr-2"/>Buscar Usuários</Button>
              </div>

              {msUsers.length > 0 && (
                <div className="border rounded-md mt-4">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12"><Checkbox onCheckedChange={(checked) => setSelectedUsers(checked ? msUsers.map(u => u.id) : [])} /></TableHead>
                        <TableHead>Nome</TableHead>
                        <TableHead>E-mail</TableHead>
                        <TableHead>Cargo</TableHead>
                        <TableHead>Status MS</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {msUsers.map(u => (
                        <TableRow key={u.id}>
                          <TableCell><Checkbox checked={selectedUsers.includes(u.id)} onCheckedChange={() => setSelectedUsers(prev => prev.includes(u.id) ? prev.filter(id => id !== u.id) : [...prev, u.id])} /></TableCell>
                          <TableCell className="font-medium">{u.displayName}</TableCell>
                          <TableCell>{u.mail || u.userPrincipalName}</TableCell>
                          <TableCell>{u.jobTitle || "-"}</TableCell>
                          <TableCell><Badge variant={u.accountEnabled ? "secondary" : "destructive"}>{u.accountEnabled ? "Ativo" : "Inativo"}</Badge></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <div className="p-4 bg-muted/50 flex justify-end">
                    <Button onClick={handleImport} disabled={loading}><RefreshCw className="w-4 h-4 mr-2"/>Importar Selecionados ({selectedUsers.length})</Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="perms">
           <Card>
            <CardHeader>
              <CardTitle>Mapeamento de Grupos</CardTitle>
              <CardDescription>Vincule grupos do Microsoft 365 a perfis internos do sistema.</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground italic">Seção em desenvolvimento: Funcionalidade de vinculação automática por grupos do Entra ID.</p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle>Histórico de Sincronização</CardTitle>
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
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
