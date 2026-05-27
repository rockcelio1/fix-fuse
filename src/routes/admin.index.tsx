import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Plus, Users, Layers, Building2, Shield, Settings2, MoreHorizontal, Globe, MessageSquare, Download, Trash2, Edit, RefreshCw, UserPlus, HelpCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MicrosoftIntegration } from "@/components/admin/MicrosoftIntegration";
import { SAMLSSOWizard } from "@/components/admin/SAMLSSOWizard";
import { UserManagement } from "@/components/admin/UserManagement";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";

function SyncHistoryTable() {
  const { data: history } = useQuery({
    queryKey: ["admin_sync_history"],
    queryFn: async () => {
      const { data, error } = await supabase.from("microsoft_365_sync_history").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Histórico de Sincronização Office 365</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data</TableHead>
              <TableHead>Domínio</TableHead>
              <TableHead>Encontrados</TableHead>
              <TableHead>Importados</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {history?.map((h: any) => (
              <TableRow key={h.id}>
                <TableCell>{new Date(h.created_at).toLocaleString()}</TableCell>
                <TableCell>{h.domain || "Todos"}</TableCell>
                <TableCell>{h.total_found}</TableCell>
                <TableCell>{h.total_imported}</TableCell>
                <TableCell>
                  <Badge variant={h.status === "success" ? "secondary" : "destructive"}>
                    {h.status}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function SubcategoriesList({ categoryId }: { categoryId: string }) {
  const { data: subcategories } = useQuery({
    queryKey: ["admin_subcategories", categoryId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ticket_subcategories")
        .select("*")
        .eq("category_id", categoryId)
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  return (
    <>
      {subcategories?.map((sub: any) => (
        <TableRow key={sub.id}>
          <TableCell className="font-medium pl-6">{sub.name}</TableCell>
          <TableCell>
            <Badge variant="outline" className="capitalize">{sub.priority_default || "Média"}</Badge>
          </TableCell>
          <TableCell>{sub.sla_default_hours}h</TableCell>
          <TableCell>{sub.group_default || "-"}</TableCell>
          <TableCell className="text-right pr-6">
            <Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button>
          </TableCell>
        </TableRow>
      ))}
    </>
  );
}

export const Route = createFileRoute("/admin/")({
  validateSearch: (search: Record<string, unknown>) => {
    return {
      tab: (search.tab as string) || "users",
    } as { tab: string };
  },
  component: AdminPage,
});

function AdminPage() {
  const { tab } = useSearch({ from: "/admin/" });
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState(0);
  const [syncStage, setSyncStage] = useState<string>("");

  const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserFullName, setNewUserFullName] = useState("");
  const [newUserPhone, setNewUserPhone] = useState("");
  const [newUserRole, setNewUserRole] = useState("solicitante");
  const [isCreatingUser, setIsCreatingUser] = useState(false);

  const { data: groups } = useQuery({
    queryKey: ["admin_groups"],
    queryFn: async () => {
      const { data, error } = await supabase.from("technical_groups").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });

  const { data: categories } = useQuery({
    queryKey: ["admin_categories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("ticket_categories").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });

  const { data: usersCount } = useQuery({
    queryKey: ["admin_users_count"],
    queryFn: async () => {
      const { count } = await supabase.from("profiles").select("*", { count: "exact", head: true });
      return count || 0;
    }
  });

  const setTab = (newTab: string) => {
    navigate({ 
      to: "/admin",
      search: { tab: newTab }, 
      replace: true 
    });
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingUser(true);

    try {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: {
          action: "register",
          email: newUserEmail,
          password: newUserPassword,
          fullName: newUserFullName,
          phone: newUserPhone,
          role: newUserRole
        }
      });

      if (error || !data.success) {
        throw new Error(data?.error || "Erro ao criar usuário");
      }

      toast.success("Usuário criado com sucesso!");
      setIsCreateUserOpen(false);
      setNewUserEmail("");
      setNewUserPassword("");
      setNewUserFullName("");
      setNewUserPhone("");
      setNewUserRole("solicitante");
      queryClient.invalidateQueries({ queryKey: ["admin_users_full"] });
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setIsCreatingUser(false);
    }
  };

  const handleSyncUsers = async () => {
    setIsSyncing(true);
    setSyncProgress(5);
    setSyncStage("Conectando ao Microsoft Graph...");
    try {
      setSyncProgress(20);
      setSyncStage("Carregando domínios do Tenant...");
      const { data: domainsData } = await supabase.functions.invoke("microsoft-graph", {
        body: { action: "list-domains" }
      });
      
      const domains = domainsData?.domains?.map((d: any) => d.id) || [];
      
      if (domains.length === 0) {
        toast.error("Nenhum domínio encontrado no Microsoft 365. Verifique as configurações.");
        setIsSyncing(false);
        setSyncProgress(0);
        return;
      }

      setSyncProgress(45);
      setSyncStage(`Buscando usuários em ${domains.length} domínio(s)...`);
      const { data: usersData } = await supabase.functions.invoke("microsoft-graph", {
        body: { action: "list-users", params: { domains } }
      });

      if (!usersData?.users || usersData.users.length === 0) {
        toast.error("Nenhum usuário encontrado para sincronizar.");
        setIsSyncing(false);
        setSyncProgress(0);
        return;
      }

      setSyncProgress(75);
      setSyncStage(`Importando ${usersData.users.length} usuários...`);
      const { data: importData } = await supabase.functions.invoke("microsoft-graph", {
        body: { action: "import-users", params: { users: usersData.users, domains } }
      });

      setSyncProgress(100);
      setSyncStage("Concluído!");

      if (importData?.success) {
        toast.success(`Sincronização concluída: ${importData.summary.imported} novos, ${importData.summary.updated} atualizados.`);
        queryClient.invalidateQueries({ queryKey: ["admin_users_full"] });
      } else {
        toast.error("Erro na sincronização: " + (importData?.error || "Erro desconhecido"));
      }
    } catch (error: any) {
      toast.error("Erro ao conectar com Microsoft 365: " + error.message);
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Painel Administrativo</h1>
          <p className="text-muted-foreground">Gerencie usuários, departamentos, grupos e categorias do sistema.</p>
        </div>
        <div className="flex gap-2">
          <Card 
            className="flex items-center px-4 py-2 bg-primary/5 border-primary/20 cursor-pointer hover:bg-primary/10 transition-colors"
            onClick={() => setTab("users")}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setTab("users"); }}
          >
            <Users className="h-4 w-4 mr-2 text-primary" />
            <div className="text-sm font-bold">
              {usersCount || 0} Usuários
            </div>
          </Card>
          <Button variant="outline" size="sm" onClick={() => setIsSettingsOpen(true)}>
            <Settings2 className="mr-2 h-4 w-4" /> Configurações Gerais
          </Button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="space-y-6">
        <TabsList className="bg-muted/50 p-1 flex flex-wrap h-auto gap-1">
          <TabsTrigger value="users" className="gap-2"><Users className="h-4 w-4" /> Usuários</TabsTrigger>
          <TabsTrigger value="departments" className="gap-2"><Building2 className="h-4 w-4" /> Departamentos</TabsTrigger>
          <TabsTrigger value="groups" className="gap-2"><Shield className="h-4 w-4" /> Grupos Técnicos</TabsTrigger>
          <TabsTrigger value="categories" className="gap-2"><Layers className="h-4 w-4" /> Categorias</TabsTrigger>
          <TabsTrigger value="help" className="gap-2"><HelpCircle className="h-4 w-4" /> Sistema de Ajuda</TabsTrigger>
        </TabsList>

        <TabsContent value="users">
          <Tabs defaultValue="profiles" className="space-y-4">
            <TabsList className="grid grid-cols-4 w-[600px] h-9 bg-muted/30">
              <TabsTrigger value="profiles" className="text-xs">Usuários e Perfis</TabsTrigger>
              <TabsTrigger value="microsoft" className="text-xs">Office 365</TabsTrigger>
              <TabsTrigger value="sso" className="text-xs">SSO Microsoft</TabsTrigger>
              <TabsTrigger value="sync-history" className="text-xs">Histórico Sync</TabsTrigger>
            </TabsList>

            <TabsContent value="profiles">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Usuários e Perfis</CardTitle>
                    <CardDescription>Gerencie o acesso e permissões de todos os usuários do sistema.</CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={() => setIsSyncModalOpen(true)}
                      className="bg-primary/5 hover:bg-primary/10 border-primary/20 text-primary"
                    >
                      <Globe className="mr-2 h-4 w-4" /> Sincronizar Office 365
                    </Button>
                    <Button 
                      size="sm" 
                      onClick={() => setIsCreateUserOpen(true)}
                      className="bg-green-600 hover:bg-green-700 text-white"
                    >
                      <UserPlus className="mr-2 h-4 w-4" /> Novo Usuário
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <UserManagement />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="microsoft">
              <MicrosoftIntegration />
            </TabsContent>

            <TabsContent value="sso">
              <SAMLSSOWizard />
            </TabsContent>

            <TabsContent value="sync-history">
              <SyncHistoryTable />
            </TabsContent>
          </Tabs>
        </TabsContent>

        <TabsContent value="departments">
           <Card><CardContent className="pt-6">Em breve...</CardContent></Card>
        </TabsContent>

        <TabsContent value="groups">
          <Card>
            <CardHeader><CardTitle>Grupos Técnicos</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Descrição</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {groups?.map((group: any) => (
                    <TableRow key={group.id}>
                      <TableCell className="font-medium">{group.name}</TableCell>
                      <TableCell>{group.description || "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="categories">
          <Card>
            <CardHeader><CardTitle>Categorias e Subcategorias</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-6">
                {categories?.map((cat: any) => (
                  <div key={cat.id} className="border rounded-lg overflow-hidden">
                    <div className="bg-muted/30 p-4 flex items-center justify-between border-b">
                      <h3 className="font-semibold text-lg">{cat.name}</h3>
                    </div>
                    <Table>
                      <TableHeader className="bg-muted/10">
                        <TableRow>
                          <TableHead className="pl-6">Subcategoria</TableHead>
                          <TableHead>Prioridade</TableHead>
                          <TableHead>SLA</TableHead>
                          <TableHead>Grupo Padrão</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        <SubcategoriesList categoryId={cat.id} />
                      </TableBody>
                    </Table>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="help">
          <Tabs defaultValue="articles" className="space-y-4">
            <TabsList className="grid grid-cols-3 w-[450px] h-9 bg-muted/30">
              <TabsTrigger value="articles" className="text-xs">Artigos do Manual</TabsTrigger>
              <TabsTrigger value="tooltips" className="text-xs">Dicas (Tooltips)</TabsTrigger>
              <TabsTrigger value="tutorial" className="text-xs">Passos do Tutorial</TabsTrigger>
            </TabsList>

            <TabsContent value="articles">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Manual e FAQ</CardTitle>
                    <CardDescription>Gerencie o conteúdo do manual e perguntas frequentes.</CardDescription>
                  </div>
                  <Button size="sm"><Plus className="h-4 w-4 mr-2" /> Novo Artigo</Button>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Título</TableHead>
                        <TableHead>Categoria</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow>
                        <TableCell className="font-medium">O que é o sistema</TableCell>
                        <TableCell><Badge variant="outline">Primeiros Passos</Badge></TableCell>
                        <TableCell><Badge>Ativo</Badge></TableCell>
                        <TableCell className="text-right"><Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button></TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="tooltips">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Explicações Automáticas (Tooltips)</CardTitle>
                    <CardDescription>Gerencie o que aparece ao passar o mouse sobre elementos.</CardDescription>
                  </div>
                  <Button size="sm"><Plus className="h-4 w-4 mr-2" /> Nova Dica</Button>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Elemento</TableHead>
                        <TableHead>Título</TableHead>
                        <TableHead className="text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow>
                        <TableCell className="font-mono text-[10px]">menu-dashboard</TableCell>
                        <TableCell>Dashboard Principal</TableCell>
                        <TableCell className="text-right"><Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button></TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="tutorial">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Passos do Tutorial Animado</CardTitle>
                    <CardDescription>Gerencie o fluxo do tour interativo.</CardDescription>
                  </div>
                  <Button size="sm"><Plus className="h-4 w-4 mr-2" /> Novo Passo</Button>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Ordem</TableHead>
                        <TableHead>Título</TableHead>
                        <TableHead>Alvo (CSS)</TableHead>
                        <TableHead className="text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow>
                        <TableCell>1</TableCell>
                        <TableCell>Menu Lateral</TableCell>
                        <TableCell className="font-mono text-[10px]">.sidebar</TableCell>
                        <TableCell className="text-right"><Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button></TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </TabsContent>
      </Tabs>

      {/* Sync Modal */}
      <Dialog open={isSyncModalOpen} onOpenChange={setIsSyncModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sincronizar Usuários Microsoft 365</DialogTitle>
            <DialogDescription>
              Esta ação buscará todos os usuários ativos no seu Microsoft 365 e atualizará a lista de participantes.
            </DialogDescription>
          </DialogHeader>
          
          {isSyncing ? (
            <div className="space-y-4 py-4">
              <div className="flex justify-between text-sm mb-1">
                <span>{syncStage}</span>
                <span>{syncProgress}%</span>
              </div>
              <Progress value={syncProgress} />
            </div>
          ) : (
            <div className="py-4">
              <p className="text-sm text-muted-foreground">
                Recomendamos realizar esta sincronização fora do horário de pico.
              </p>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsSyncModalOpen(false)} disabled={isSyncing}>Cancelar</Button>
            <Button onClick={handleSyncUsers} disabled={isSyncing}>
              {isSyncing ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Globe className="mr-2 h-4 w-4" />}
              Iniciar Sincronização
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create User Modal */}
      <Dialog open={isCreateUserOpen} onOpenChange={setIsCreateUserOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Criar Novo Usuário</DialogTitle>
            <DialogDescription>Cadastre um novo usuário manualmente no sistema.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateUser} className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Nome Completo</Label>
              <Input value={newUserFullName} onChange={e => setNewUserFullName(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label>E-mail</Label>
              <Input type="email" value={newUserEmail} onChange={e => setNewUserEmail(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label>Telefone</Label>
              <Input value={newUserPhone} onChange={e => setNewUserPhone(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Senha Temporária</Label>
              <Input type="password" value={newUserPassword} onChange={e => setNewUserPassword(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label>Perfil de Acesso</Label>
              <Select value={newUserRole} onValueChange={setNewUserRole}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="solicitante">Solicitante</SelectItem>
                  <SelectItem value="tecnico">Técnico</SelectItem>
                  <SelectItem value="coordenador">Coordenador</SelectItem>
                  <SelectItem value="administrador">Administrador</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => setIsCreateUserOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={isCreatingUser}>
                {isCreatingUser ? "Criando..." : "Criar Usuário"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
