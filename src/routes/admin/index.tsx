import { createFileRoute } from "@tanstack/react-router";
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
import { Plus, Users, Layers, Building2, Shield, Settings2, MoreHorizontal, Globe, MessageSquare, Download, Trash2, Edit } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MicrosoftIntegration } from "@/components/admin/MicrosoftIntegration";
import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";


function ParticipantsTable() {
  const { data: participants } = useQuery({
    queryKey: ["admin_participants"],
    queryFn: async () => {
      const { data, error } = await supabase.from("participants").select("*").order("full_name");
      if (error) throw error;
      return data;
    },
  });

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Nome</TableHead>
          <TableHead>E-mail</TableHead>
          <TableHead>Cargo</TableHead>
          <TableHead>Origem</TableHead>
          <TableHead>Status MS</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {participants?.map((p: any) => (
          <TableRow key={p.id}>
            <TableCell className="font-medium">{p.full_name}</TableCell>
            <TableCell>{p.email}</TableCell>
            <TableCell>{p.job_title}</TableCell>
            <TableCell>
              <Badge variant={p.origin === "office_365" ? "default" : "secondary"}>
                {p.origin === "office_365" ? "Office 365" : "Manual"}
              </Badge>
            </TableCell>
            <TableCell>
              <Badge variant={p.is_active_microsoft ? "secondary" : "destructive"}>
                {p.is_active_microsoft ? "Ativo" : "Inativo"}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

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

export const Route = createFileRoute("/admin/")({
  component: AdminPage,
});

function SubjectsTable() {
  const queryClient = useQueryClient();
  const [newSubject, setNewSubject] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");

  const { data: subjects } = useQuery({
    queryKey: ["admin_subjects"],
    queryFn: async () => {
      const { data, error } = await supabase.from("ticket_subjects").select("*").order("subject");
      if (error) throw error;
      return data;
    },
  });

  const handleAdd = async () => {
    if (!newSubject) return;
    const { error } = await supabase.from("ticket_subjects").insert({ subject: newSubject });
    if (error) toast.error("Erro ao adicionar: " + error.message);
    else {
      toast.success("Assunto adicionado");
      setNewSubject("");
      queryClient.invalidateQueries({ queryKey: ["admin_subjects"] });
    }
  };

  const handleUpdate = async (id: string) => {
    const { error } = await supabase.from("ticket_subjects").update({ subject: editValue }).eq("id", id);
    if (error) toast.error("Erro ao atualizar");
    else {
      toast.success("Atualizado");
      setEditingId(null);
      queryClient.invalidateQueries({ queryKey: ["admin_subjects"] });
    }
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("ticket_subjects").delete().eq("id", id);
    if (error) toast.error("Erro ao deletar");
    else {
      toast.success("Deletado");
      queryClient.invalidateQueries({ queryKey: ["admin_subjects"] });
    }
  };

  const handleDownload = () => {
    const content = subjects?.map(s => s.subject).join("\n") || "";
    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "assuntos_chamados.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Input 
          placeholder="Novo assunto..." 
          value={newSubject} 
          onChange={e => setNewSubject(e.target.value)}
          onKeyDown={e => e.key === "Enter" && handleAdd()}
        />
        <Button onClick={handleAdd}><Plus className="w-4 h-4 mr-2"/> Adicionar</Button>
        <Button variant="outline" onClick={handleDownload}><Download className="w-4 h-4 mr-2"/> Baixar Lista</Button>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Assunto</TableHead>
            <TableHead className="text-right">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {subjects?.map((s: any) => (
            <TableRow key={s.id}>
              <TableCell>
                {editingId === s.id ? (
                  <Input 
                    value={editValue} 
                    onChange={e => setEditValue(e.target.value)}
                    onBlur={() => handleUpdate(s.id)}
                    onKeyDown={e => e.key === "Enter" && handleUpdate(s.id)}
                    autoFocus
                  />
                ) : s.subject}
              </TableCell>
              <TableCell className="text-right">
                <Button variant="ghost" size="icon" onClick={() => { setEditingId(s.id); setEditValue(s.subject); }}>
                  <Edit className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(s.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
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
      <TableRow>
        <TableCell colSpan={5} className="text-center py-2">
          <Button variant="ghost" size="sm" className="text-primary gap-1">
            <Plus className="h-3 w-3" /> Adicionar Subcategoria
          </Button>
        </TableCell>
      </TableRow>
    </>
  );
}

function AdminPage() {
  const queryClient = useQueryClient();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [appSettings, setAppSettings] = useState<any>({
    systemName: "CHAMADOS FACOM",
    maintenanceMode: false
  });

  const { data: dbSettings } = useQuery({
    queryKey: ["app_settings"],
    queryFn: async () => {
      const { data } = await supabase.from("app_settings").select("*");
      if (data) {
        const settingsMap: any = {};
        data.forEach(s => settingsMap[s.key] = s.value);
        if (settingsMap.system_name) setAppSettings((prev: any) => ({ ...prev, systemName: settingsMap.system_name }));
        if (settingsMap.maintenance_mode) setAppSettings((prev: any) => ({ ...prev, maintenanceMode: settingsMap.maintenance_mode }));
        return settingsMap;
      }
      return {};
    }
  });

  const saveAppSettings = async () => {
    const promises = [
      supabase.from("app_settings").upsert({ key: "system_name", value: appSettings.systemName }),
      supabase.from("app_settings").upsert({ key: "maintenance_mode", value: appSettings.maintenanceMode })
    ];
    await Promise.all(promises);
    toast.success("Configurações salvas");
    setIsSettingsOpen(false);
  };


  const { data: profiles, refetch: refetchProfiles } = useQuery({
    queryKey: ["admin_profiles"],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*, user_roles(role)").order("full_name");
      if (error) throw error;
      return data;
    },
  });

  const { data: departments } = useQuery({
    queryKey: ["admin_departments"],
    queryFn: async () => {
      const { data, error } = await supabase.from("departments").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });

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


  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Painel Administrativo</h1>
          <p className="text-muted-foreground">Gerencie usuários, departamentos, grupos e categorias do sistema.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setIsSettingsOpen(true)}>
          <Settings2 className="mr-2 h-4 w-4" /> Configurações Gerais
        </Button>
      </div>


      <Tabs defaultValue="users" className="space-y-6">
        <TabsList className="bg-muted/50 p-1">
          <TabsTrigger value="users" className="gap-2">
            <Users className="h-4 w-4" /> Usuários
          </TabsTrigger>
          <TabsTrigger value="departments" className="gap-2">
            <Building2 className="h-4 w-4" /> Departamentos
          </TabsTrigger>
          <TabsTrigger value="groups" className="gap-2">
            <Shield className="h-4 w-4" /> Grupos Técnicos
          </TabsTrigger>
          <TabsTrigger value="categories" className="gap-2">
            <Layers className="h-4 w-4" /> Categorias
          </TabsTrigger>
          <TabsTrigger value="microsoft" className="gap-2">
            <Globe className="h-4 w-4" /> Configuração Office 365
          </TabsTrigger>
          <TabsTrigger value="participants" className="gap-2">
            <Users className="h-4 w-4" /> Participantes
          </TabsTrigger>
          <TabsTrigger value="sync-history" className="gap-2">
            <RefreshCw className="h-4 w-4" /> Histórico de Sincronização
          </TabsTrigger>
          <TabsTrigger value="subjects" className="gap-2">
            <MessageSquare className="h-4 w-4" /> Assuntos
          </TabsTrigger>
        </TabsList>


        <TabsContent value="users">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Usuários e Perfis</CardTitle>
                <CardDescription>Gerencie o acesso e permissões de todos os usuários do sistema.</CardDescription>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => refetchProfiles()}>
                  <RefreshCw className="mr-2 h-4 w-4" /> Atualizar
                </Button>
                <Button size="sm">
                  <Plus className="mr-2 h-4 w-4" /> Convidar Usuário
                </Button>
              </div>

            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Papel</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Grupo Técnico</TableHead>
                    <TableHead className="text-right">Ações</TableHead>

                  </TableRow>
                </TableHeader>
                <TableBody>
                  {profiles?.map((profile: any) => (
                    <TableRow key={profile.id}>
                      <TableCell className="font-medium">{profile.full_name}</TableCell>
                      <TableCell>{profile.email}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize">
                          {profile.user_roles?.[0]?.role || "solicitante"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={profile.is_active ? "default" : "secondary"}>
                          {profile.is_active ? "Ativo" : "Inativo"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Select onValueChange={async (groupId) => {
                          const { error } = await supabase.from("user_groups").upsert({ 
                            user_id: profile.id, 
                            group_id: groupId 
                          }, { onConflict: 'user_id,group_id' });
                          if (error) toast.error("Erro ao atribuir grupo");
                          else toast.success("Grupo atribuído");
                        }}>
                          <SelectTrigger className="h-8 w-[150px]">
                            <SelectValue placeholder="Sem grupo" />
                          </SelectTrigger>
                          <SelectContent>
                            {groups?.map((g: any) => (
                              <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>

                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="departments">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Departamentos</CardTitle>
                <CardDescription>Estrutura organizacional da empresa.</CardDescription>
              </div>
              <Button size="sm">
                <Plus className="mr-2 h-4 w-4" /> Novo Departamento
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {departments?.map((dept) => (
                    <TableRow key={dept.id}>
                      <TableCell className="font-medium">{dept.name}</TableCell>
                      <TableCell>{dept.description || "-"}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="groups">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Grupos Técnicos</CardTitle>
                <CardDescription>Equipes responsáveis pelo atendimento dos chamados.</CardDescription>
              </div>
              <Button size="sm">
                <Plus className="mr-2 h-4 w-4" /> Novo Grupo
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {groups?.map((group) => (
                    <TableRow key={group.id}>
                      <TableCell className="font-medium">{group.name}</TableCell>
                      <TableCell>{group.description || "-"}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="categories">
          <div className="space-y-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Categorias e Subcategorias</CardTitle>
                  <CardDescription>Estrutura corporativa de atendimento.</CardDescription>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => {/* TODO: CSV Import */}}>
                    <Download className="mr-2 h-4 w-4" /> Importar CSV
                  </Button>
                  <Button size="sm">
                    <Plus className="mr-2 h-4 w-4" /> Nova Categoria
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-6">
                  {categories?.map((cat: any) => (
                    <div key={cat.id} className="border rounded-lg overflow-hidden">
                      <div className="bg-muted/30 p-4 flex items-center justify-between border-b">
                        <div className="flex items-center gap-3">
                          <Layers className="h-5 w-5 text-primary" />
                          <div>
                            <h3 className="font-semibold text-lg flex items-center gap-2">
                              {cat.name}
                              {!cat.active && <Badge variant="secondary">Inativo</Badge>}
                            </h3>
                            <p className="text-sm text-muted-foreground flex items-center gap-1">
                              Ícone: <Badge variant="outline" className="text-[10px] uppercase">{cat.icon}</Badge>
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button variant="ghost" size="sm"><Edit className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="sm" className="text-destructive"><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </div>
                      <div className="p-0">
                        <Table>
                          <TableHeader className="bg-muted/10">
                            <TableRow>
                              <TableHead className="pl-6">Subcategoria</TableHead>
                              <TableHead>Prioridade</TableHead>
                              <TableHead>SLA</TableHead>
                              <TableHead>Grupo Padrão</TableHead>
                              <TableHead className="text-right pr-6">Ações</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            <SubcategoriesList categoryId={cat.id} />
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="microsoft">
          <MicrosoftIntegration />
        </TabsContent>

        <TabsContent value="participants">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Participantes do Fluxo</CardTitle>
                <CardDescription>Usuários importados ou vinculados ao Office 365.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <ParticipantsTable />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="sync-history">
          <SyncHistoryTable />
        </TabsContent>

        <TabsContent value="subjects">
          <Card>
            <CardHeader>
              <CardTitle>Assuntos Pré-definidos</CardTitle>
              <CardDescription>Gerencie os assuntos frequentes para facilitar a abertura de chamados.</CardDescription>
            </CardHeader>
            <CardContent>
              <SubjectsTable />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Configurações Gerais do Sistema</DialogTitle>
            <DialogDescription>Ajuste as preferências globais do Facom Desk.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="sys-name">Nome do Sistema</Label>
              <Input 
                id="sys-name" 
                value={appSettings.systemName} 
                onChange={e => setAppSettings({...appSettings, systemName: e.target.value})} 
              />
            </div>
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label>Modo de Manutenção</Label>
                <p className="text-sm text-muted-foreground">Impede o acesso de usuários comuns.</p>
              </div>
              {/* Simple switch simulation using a select or checkbox if switch not imported, but I imported switch in MicrosoftIntegration. Let's use a checkbox for simplicity here or import Switch if available in admin/index too. I'll use a Button toggle. */}
              <Button 
                variant={appSettings.maintenanceMode ? "destructive" : "outline"}
                onClick={() => setAppSettings({...appSettings, maintenanceMode: !appSettings.maintenanceMode})}
              >
                {appSettings.maintenanceMode ? "Ativado" : "Desativado"}
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={saveAppSettings}>Salvar Alterações</Button>
          </DialogFooter>

        </DialogContent>
      </Dialog>
    </div>
  );
}

