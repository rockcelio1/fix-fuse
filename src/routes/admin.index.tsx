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
import { Plus, Users, Layers, Building2, Shield, Settings2, MoreHorizontal, Globe, MessageSquare, Download, Trash2, Edit, RefreshCw, UserPlus, Save, HelpCircle, Book, MousePointer2, Layout } from "lucide-react";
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

function ParticipantsTable({ participants }: { participants: any[] | undefined }) {
  const queryClient = useQueryClient();

  const exportToUsers = async () => {
    if (!participants || participants.length === 0) {
      toast.error("Nenhum participante para exportar.");
      return;
    }

    const toastId = toast.loading("Exportando participantes para usuários...");
    
    try {
      let imported = 0;
      let updated = 0;

      for (const p of participants) {
        // Dados para o perfil
        const profileData = {
          microsoft_user_id: p.microsoft_user_id,
          full_name: p.full_name,
          email: p.email,
          job_title: p.job_title,
          is_active: p.is_active_microsoft !== false, // Default para ativo se não explicitamente inativo
          phone: p.phone || p.mobile_whatsapp,
          updated_at: new Date().toISOString()
        };

        // Verifica se já existe perfil com este e-mail ou microsoft_user_id
        let query = supabase.from("profiles").select("id").eq("email", p.email);
        if (p.microsoft_user_id) {
          query = supabase.from("profiles").select("id").or(`email.eq.${p.email},microsoft_user_id.eq.${p.microsoft_user_id}`);
        }
        
        const { data: existingProfile } = await query.maybeSingle();

        if (existingProfile) {
          const { error: updateError } = await supabase.from("profiles").update(profileData).eq("id", existingProfile.id);
          if (!updateError) updated++;
        } else {
          // Insere novo perfil com ID aleatório (já que não tem auth.user vinculado ainda)
          const { error: insertError } = await supabase.from("profiles").insert({
            ...profileData,
            id: crypto.randomUUID()
          });
          if (!insertError) imported++;
        }
      }

      toast.success(`Exportação concluída: ${imported} novos usuários, ${updated} atualizados.`, { id: toastId });
      queryClient.invalidateQueries({ queryKey: ["admin_profiles"] });
    } catch (error: any) {
      toast.error("Erro na exportação: " + error.message, { id: toastId });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end gap-2">
        <Button 
          variant="outline" 
          size="sm" 
          onClick={() => queryClient.invalidateQueries({ queryKey: ["admin_participants"] })}
        >
          <RefreshCw className="mr-2 h-4 w-4" /> Atualizar
        </Button>
        <Button 
          variant="outline" 
          size="sm" 
          onClick={exportToUsers}
          className="bg-primary/5 hover:bg-primary/10 border-primary/20 text-primary"
        >
          <UserPlus className="mr-2 h-4 w-4" /> Exportar para Usuários
        </Button>
      </div>
      <div className="rounded-md border">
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
      </div>
    </div>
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
  validateSearch: (search: Record<string, unknown>) => {
    return {
      tab: (search.tab as string) || "users",
    } as { tab: string };
  },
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
  const { tab } = useSearch({ from: "/admin/" });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState(0);
  const [syncStage, setSyncStage] = useState<string>("");
  const [isSavingProfiles, setIsSavingProfiles] = useState(false);

  // New states for User Creation (Phase 1)
  const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserFullName, setNewUserFullName] = useState("");
  const [newUserRole, setNewUserRole] = useState("solicitante");
  const [isCreatingUser, setIsCreatingUser] = useState(false);


  useEffect(() => {
    const channel = supabase
      .channel("admin-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "profiles" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["admin_profiles"] });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "participants" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["admin_participants"] });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "microsoft_365_sync_history" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["admin_sync_history"] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  const { data: participants } = useQuery({
    queryKey: ["admin_participants"],
    queryFn: async () => {
      const { data, error } = await supabase.from("participants").select("*").order("full_name");
      if (error) throw error;
      return data;
    },
  });
  const [appSettings, setAppSettings] = useState<any>({
    systemName: "CHAMADOS FACOM",
    maintenanceMode: false
  });

  const setTab = (newTab: string) => {
    navigate({ 
      to: "/admin",
      search: { tab: newTab }, 
      replace: true 
    });
  };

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
        refetchProfiles();
        queryClient.invalidateQueries({ queryKey: ["admin_participants"] });
      } else {
        toast.error("Erro na sincronização: " + (importData?.error || "Erro desconhecido"));
      }
    } catch (error: any) {
      toast.error("Erro ao conectar com Microsoft 365: " + error.message);
    } finally {
      setTimeout(() => {
        setIsSyncing(false);
        setSyncProgress(0);
        setSyncStage("");
        setIsSyncModalOpen(false);
      }, 800);
    }
  };

  const handleSaveProfiles = async () => {
    setIsSavingProfiles(true);
    const toastId = toast.loading("Salvando usuários e perfis...");
    try {
      const { data: parts, error: pErr } = await supabase
        .from("participants")
        .select("*")
        .eq("origin", "office_365");
      if (pErr) throw pErr;

      let imported = 0;
      let updated = 0;
      for (const p of parts || []) {
        const profileData: any = {
          microsoft_user_id: p.microsoft_user_id,
          full_name: p.full_name,
          email: p.email,
          job_title: p.job_title,
          is_active: p.is_active_microsoft !== false,
          phone: p.phone || p.mobile_whatsapp,
          updated_at: new Date().toISOString(),
        };
        const { data: existing } = await supabase
          .from("profiles")
          .select("id")
          .eq("email", p.email)
          .maybeSingle();
        if (existing) {
          await supabase.from("profiles").update(profileData).eq("id", existing.id);
          updated++;
        } else {
          await supabase.from("profiles").insert({ ...profileData, id: crypto.randomUUID() });
          imported++;
        }
      }
      toast.success(`Perfis salvos: ${imported} novos, ${updated} atualizados.`, { id: toastId });
      refetchProfiles();
    } catch (error: any) {
      toast.error("Erro ao salvar perfis: " + error.message, { id: toastId });
    } finally {
      setIsSavingProfiles(false);
    }
  };

  const handleRefreshProfiles = async () => {
    await Promise.all([
      refetchProfiles(),
      queryClient.invalidateQueries({ queryKey: ["admin_participants"] }),
    ]);
    toast.success("Lista de usuários atualizada.");
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingUser(true);

    try {
      const { data, error } = await supabase.functions.invoke("admin-create-user", {
        body: {
          email: newUserEmail,
          password: newUserPassword,
          full_name: newUserFullName,
          role: newUserRole
        }
      });

      if (error || !data.success) {
        throw new Error(data?.error || error?.message || "Erro ao criar usuário");
      }

      toast.success("Usuário criado com sucesso!");
      setIsCreateUserOpen(false);
      setNewUserEmail("");
      setNewUserPassword("");
      setNewUserFullName("");
      setNewUserRole("solicitante");
      refetchProfiles();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setIsCreatingUser(false);
    }
  };



  const { data: profiles, refetch: refetchProfiles } = useQuery({
    queryKey: ["admin_profiles"],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*, user_roles(role)").order("full_name");
      if (error) throw error;
      return data;
    },
  });

  const handleUpdateRole = async (userId: string, role: string) => {
    try {
      // Deleta papéis existentes para este usuário
      const { error: deleteError } = await supabase
        .from("user_roles")
        .delete()
        .eq("user_id", userId);

      if (deleteError) throw deleteError;

      // Insere o novo papel
      const { error: insertError } = await supabase
        .from("user_roles")
        .insert({ user_id: userId, role: role as any });

      if (insertError) throw insertError;

      toast.success("Papel atualizado com sucesso");
      refetchProfiles();
    } catch (error: any) {
      toast.error("Erro ao atualizar papel: " + error.message);
    }
  };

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
        <div className="flex gap-2">
          <Card className="flex items-center px-4 py-2 bg-primary/5 border-primary/20">
            <Users className="h-4 w-4 mr-2 text-primary" />
            <div className="text-sm font-bold">
              {profiles?.length || 0} Usuários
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
          <TabsTrigger value="subjects" className="gap-2"><MessageSquare className="h-4 w-4" /> Assuntos</TabsTrigger>
          <TabsTrigger value="help" className="gap-2"><HelpCircle className="h-4 w-4" /> Sistema de Ajuda</TabsTrigger>
        </TabsList>

        <TabsContent value="users">
          <Tabs defaultValue="profiles" className="space-y-4">
            <TabsList className="grid grid-cols-5 w-[750px] h-9 bg-muted/30">
              <TabsTrigger value="profiles" className="text-xs">Usuários e Perfis ({profiles?.length || 0})</TabsTrigger>
              <TabsTrigger value="microsoft" className="text-xs">Office 365</TabsTrigger>
              <TabsTrigger value="sso" className="text-xs">SSO Microsoft</TabsTrigger>
              <TabsTrigger value="participants" className="text-xs">Participantes ({participants?.length || 0})</TabsTrigger>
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
                    <Button variant="outline" size="sm" onClick={handleRefreshProfiles}>
                      <RefreshCw className="mr-2 h-4 w-4" /> Atualizar
                    </Button>
                    <Button 
                      size="sm" 
                      onClick={() => setIsCreateUserOpen(true)}
                      className="bg-green-600 hover:bg-green-700 text-white"
                    >
                      <UserPlus className="mr-2 h-4 w-4" /> Novo Usuário
                    </Button>
                    <Button 
                      size="sm" 
                      onClick={handleSaveProfiles}

                      disabled={isSavingProfiles}
                      className="bg-primary hover:bg-primary/90"
                    >
                      <Save className="mr-2 h-4 w-4" /> {isSavingProfiles ? "Salvando..." : "Salvar"}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Nome</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Origem</TableHead>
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
                            <Badge variant={profile.microsoft_user_id ? "default" : "secondary"}>
                              {profile.microsoft_user_id ? "Office 365" : "Manual"}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Select 
                              defaultValue={profile.user_roles?.[0]?.role || "solicitante"}
                              onValueChange={(value) => handleUpdateRole(profile.id, value)}
                            >
                              <SelectTrigger className="h-8 w-[140px] capitalize">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="solicitante">Solicitante</SelectItem>
                                <SelectItem value="tecnico">Técnico</SelectItem>
                                <SelectItem value="coordenador">Coordenador</SelectItem>
                                <SelectItem value="administrador">Administrador</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell><Badge variant={profile.is_active ? "default" : "secondary"}>{profile.is_active ? "Ativo" : "Inativo"}</Badge></TableCell>
                          <TableCell>
                            <Select onValueChange={async (groupId) => {
                              const { error } = await supabase.from("user_groups").upsert({ user_id: profile.id, group_id: groupId }, { onConflict: 'user_id,group_id' });
                              if (error) toast.error("Erro ao atribuir grupo");
                              else toast.success("Grupo atribuído");
                            }}>
                              <SelectTrigger className="h-8 w-[150px]"><SelectValue placeholder="Sem grupo" /></SelectTrigger>
                              <SelectContent>
                                {groups?.map((g: any) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="text-right"><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="microsoft">
              <MicrosoftIntegration />
            </TabsContent>

            <TabsContent value="sso">
              <SAMLSSOWizard />
            </TabsContent>

            <TabsContent value="participants">

              <Card>
                <CardHeader><CardTitle>Participantes do Fluxo</CardTitle></CardHeader>
                <CardContent><ParticipantsTable participants={participants} /></CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="sync-history">
              <SyncHistoryTable />
            </TabsContent>
          </Tabs>
        </TabsContent>

        <TabsContent value="departments">
          <Card>
            <CardHeader><CardTitle>Departamentos</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Descrição</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {departments?.map((dept) => (
                    <TableRow key={dept.id}>
                      <TableCell className="font-medium">{dept.name}</TableCell>
                      <TableCell>{dept.description || "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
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
                  {groups?.map((group) => (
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


        <TabsContent value="subjects">
          <Card>
            <CardHeader><CardTitle>Assuntos Pré-definidos</CardTitle></CardHeader>
            <CardContent><SubjectsTable /></CardContent>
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

      <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Configurações Gerais</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Nome do Sistema</Label>
              <Input value={appSettings.systemName} onChange={e => setAppSettings({...appSettings, systemName: e.target.value})} />
            </div>
            <div className="flex items-center justify-between">
              <Label>Modo de Manutenção</Label>
              <Button variant={appSettings.maintenanceMode ? "destructive" : "outline"} onClick={() => setAppSettings({...appSettings, maintenanceMode: !appSettings.maintenanceMode})}>
                {appSettings.maintenanceMode ? "Ativado" : "Desativado"}
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={saveAppSettings}>Salvar Alterações</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isSyncModalOpen} onOpenChange={setIsSyncModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sincronizar com Office 365</DialogTitle>
            <DialogDescription>
              Esta ação irá buscar todos os usuários do seu Tenant Microsoft 365 e atualizar a base de dados local.
            </DialogDescription>
          </DialogHeader>
          <div className="py-6 flex flex-col items-center justify-center space-y-4">
            <div className={`p-4 rounded-full bg-primary/10 ${isSyncing ? 'animate-pulse' : ''}`}>
              <RefreshCw className={`h-12 w-12 text-primary ${isSyncing ? 'animate-spin' : ''}`} />
            </div>
            {(isSyncing || syncProgress > 0) && (
              <div className="w-full space-y-2">
                <p className="text-sm font-medium text-center">{syncStage || "Aguardando..."}</p>
                <Progress value={syncProgress} className="h-2 w-full" />
                <p className="text-xs text-muted-foreground text-center">{syncProgress}%</p>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsSyncModalOpen(false)} disabled={isSyncing}>Cancelar</Button>
            <Button onClick={handleSyncUsers} disabled={isSyncing}>
              {isSyncing ? "Sincronizando..." : "Iniciar Sincronização"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isCreateUserOpen} onOpenChange={setIsCreateUserOpen}>

        <DialogContent>
          <DialogHeader>
            <DialogTitle>Criar Novo Usuário (Fase 1)</DialogTitle>
            <DialogDescription>
              Cadastre um novo usuário diretamente no sistema com e-mail e senha.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateUser} className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="create-fullName">Nome Completo</Label>
              <Input
                id="create-fullName"
                placeholder="Ex: João Silva"
                value={newUserFullName}
                onChange={(e) => setNewUserFullName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-email">E-mail</Label>
              <Input
                id="create-email"
                type="email"
                placeholder="usuario@facom.com.br"
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-password">Senha Provisória</Label>
              <Input
                id="create-password"
                type="password"
                placeholder="Mínimo 6 caracteres"
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                required
                minLength={6}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-role">Papel / Nível de Acesso</Label>
              <Select value={newUserRole} onValueChange={setNewUserRole}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um papel" />
                </SelectTrigger>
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

