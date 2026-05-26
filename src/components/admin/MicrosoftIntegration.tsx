import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, RefreshCw, CheckCircle2, AlertCircle, Users, Settings } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";

export function MicrosoftIntegration() {
  const queryClient = useQueryClient();
  const [tenantId, setTenantId] = useState("");
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [isSecretModified, setIsSecretModified] = useState(false);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);

  // Fetch current settings
  const { data: settings, isLoading: isLoadingSettings } = useQuery({
    queryKey: ["microsoft_settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("microsoft_365_settings").select("*").maybeSingle();
      if (error) throw error;
      if (data) {
        setTenantId(data.tenant_id);
        setClientId(data.client_id);
        setClientSecret("********"); // Don't show the real secret
      }
      return data;
    },
  });

  // Fetch Microsoft Users
  const { data: m365Users, isLoading: isLoadingUsers, refetch: fetchM365Users } = useQuery({
    queryKey: ["microsoft_users"],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("microsoft-graph", {
        body: { action: "list-users" },
      });
      if (error || !data.success) throw new Error(data?.error || "Erro ao buscar usuários");
      return data.users as any[];
    },
    enabled: false,
  });

  // Save Settings Mutation
  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: any = {
        tenant_id: tenantId,
        client_id: clientId,
      };
      
      if (isSecretModified) {
        payload.client_secret = clientSecret;
      }

      if (settings?.id) {
        const { error } = await supabase
          .from("microsoft_365_settings")
          .update(payload)
          .eq("id", settings.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("microsoft_365_settings")
          .insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("Configurações salvas com sucesso!");
      setIsSecretModified(false);
      queryClient.invalidateQueries({ queryKey: ["microsoft_settings"] });
    },
    onError: (error: any) => {
      toast.error(`Erro ao salvar: ${error.message}`);
    },
  });

  // Test Connection Mutation
  const testMutation = useMutation({
    mutationFn: async () => {
      const body: any = { action: "test-connection" };
      if (isSecretModified) {
        body.settings = {
          tenant_id: tenantId,
          client_id: clientId,
          client_secret: clientSecret
        };
      }
      
      const { data, error } = await supabase.functions.invoke("microsoft-graph", {
        body,
      });
      if (error || !data.success) throw new Error(data?.error || "Falha na conexão");
      return data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
    },
    onError: (error: any) => {
      toast.error(error.message);
    },
  });

  // Import Users Mutation
  const importMutation = useMutation({
    mutationFn: async () => {
      const usersToImport = m365Users?.filter(u => selectedUsers.includes(u.mail || u.userPrincipalName));
      const { data, error } = await supabase.functions.invoke("microsoft-graph", {
        body: { action: "import-users", usersToImport },
      });
      if (error || !data.success) throw new Error(data?.error || "Erro na importação");
      return data;
    },
    onSuccess: (data) => {
      toast.success(`${data.importedCount} usuários importados/atualizados com sucesso!`);
      setSelectedUsers([]);
      queryClient.invalidateQueries({ queryKey: ["microsoft_settings"] });
    },
    onError: (error: any) => {
      toast.error(error.message);
    },
  });

  const toggleUser = (email: string) => {
    setSelectedUsers(prev => 
      prev.includes(email) ? prev.filter(e => e !== email) : [...prev, email]
    );
  };

  const selectAll = () => {
    if (m365Users) {
      if (selectedUsers.length === m365Users.length) {
        setSelectedUsers([]);
      } else {
        setSelectedUsers(m365Users.map(u => u.mail || u.userPrincipalName));
      }
    }
  };

  if (isLoadingSettings) return <div className="flex justify-center p-12"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-primary" />
            <CardTitle>Configurações Microsoft 365</CardTitle>
          </div>
          <CardDescription>
            Configure as credenciais do Azure AD (Microsoft Entra ID) para importar usuários.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="tenantId">Tenant ID</Label>
              <Input 
                id="tenantId" 
                placeholder="Ex: 00000000-0000-0000-0000-000000000000" 
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="clientId">Client ID</Label>
              <Input 
                id="clientId" 
                placeholder="Ex: 00000000-0000-0000-0000-000000000000" 
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="clientSecret">Client Secret</Label>
            <Input 
              id="clientSecret" 
              type="password"
              placeholder="Sua chave secreta"
              value={clientSecret}
              onChange={(e) => {
                setClientSecret(e.target.value);
                setIsSecretModified(true);
              }}
              onFocus={() => {
                if (!isSecretModified) {
                  setClientSecret("");
                  setIsSecretModified(true);
                }
              }}
            />
          </div>
          {settings?.last_sync_at && (
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <RefreshCw className="h-3 w-3" />
              Última sincronização: {new Date(settings.last_sync_at).toLocaleString()}
            </p>
          )}
        </CardContent>
        <CardFooter className="flex justify-between gap-4">
          <Button 
            variant="outline" 
            onClick={() => testMutation.mutate()}
            disabled={testMutation.isPending}
          >
            {testMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Testar conexão"}
          </Button>
          <Button 
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Salvar Configurações"}
          </Button>
        </CardFooter>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              <CardTitle>Importar Usuários</CardTitle>
            </div>
            <CardDescription>
              Busque e selecione os usuários do Microsoft 365 para importar ou atualizar.
            </CardDescription>
          </div>
          <Button 
            variant="secondary" 
            size="sm"
            onClick={() => fetchM365Users()}
            disabled={isLoadingUsers}
          >
            {isLoadingUsers ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Buscar Usuários
          </Button>
        </CardHeader>
        <CardContent>
          {!m365Users ? (
            <div className="text-center py-12 border-2 border-dashed rounded-lg">
              <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-20" />
              <p className="text-muted-foreground">Clique em "Buscar Usuários" para listar o diretório do M365.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-md border max-h-[400px] overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[50px]">
                        <Checkbox 
                          checked={selectedUsers.length === m365Users.length && m365Users.length > 0}
                          onCheckedChange={selectAll}
                        />
                      </TableHead>
                      <TableHead>Nome</TableHead>
                      <TableHead>E-mail</TableHead>
                      <TableHead>Cargo/Setor</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {m365Users.map((user) => {
                      const email = user.mail || user.userPrincipalName;
                      return (
                        <TableRow key={email}>
                          <TableCell>
                            <Checkbox 
                              checked={selectedUsers.includes(email)}
                              onCheckedChange={() => toggleUser(email)}
                            />
                          </TableCell>
                          <TableCell className="font-medium">{user.displayName}</TableCell>
                          <TableCell className="text-xs">{email}</TableCell>
                          <TableCell className="text-xs">
                            {user.jobTitle || "-"}<br/>
                            <span className="text-muted-foreground">{user.department || "-"}</span>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">
                  {selectedUsers.length} usuários selecionados
                </span>
                <Button 
                  onClick={() => importMutation.mutate()}
                  disabled={selectedUsers.length === 0 || importMutation.isPending}
                >
                  {importMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                  Importar selecionados
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
