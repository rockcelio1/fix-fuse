/**
 * Configurações > OneDrive / Armazenamento (admin)
 *
 * Casca da Fase 1 da integração OneDrive.
 *
 * Esta tela permite ao administrador:
 *  - Ver o status atual da integração (conector vinculado pela Lovable).
 *  - Configurar o roteamento por funcionalidade (qual feature usa OneDrive
 *    ou storage padrão do sistema).
 *  - Configurar o modo de fallback.
 *  - Visualizar os últimos eventos de auditoria.
 *
 * Comportamento atual:
 *  - As feature flags VITE_ENABLE_ONEDRIVE_STORAGE / *_ROUTING começam em `false`.
 *    Enquanto estiverem em `false`, o sistema continua se comportando como hoje,
 *    independentemente do que esteja configurado nesta tela.
 *  - Os botões de Conectar / Testar Upload aparecem como "em breve" — a etapa
 *    de upload real para o OneDrive será habilitada em uma fase seguinte,
 *    quando as edge functions correspondentes forem entregues.
 */

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { Cloud, AlertTriangle, ShieldCheck, Loader2, ArrowLeft, Info } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { invalidateStorageRouteCache } from "@/services/fileStorageService";

interface FeatureRoute {
  id: string;
  feature_key: string;
  feature_label: string;
  provider: "inherit" | "system_default" | "onedrive" | "disabled";
  folder_template: string | null;
  enabled: boolean;
}

interface IntegrationSettings {
  id: string;
  status: string;
  account_label: string | null;
  tenant_label: string | null;
  root_folder_path: string | null;
  fallback_mode: "disabled" | "system_default";
  last_verified_at: string | null;
  last_error: string | null;
}

interface AuditRow {
  id: string;
  created_at: string;
  event_type: string;
  provider: string | null;
  message: string | null;
  error_code: string | null;
}

const FLAG_ON = (import.meta as any).env?.VITE_ENABLE_ONEDRIVE_STORAGE === "true";

export default function StorageOneDrivePage() {
  const navigate = useNavigate();
  const { role, loading: userLoading } = useCurrentUser();
  const isAdmin = role === "administrador";

  const [settings, setSettings] = useState<IntegrationSettings | null>(null);
  const [routes, setRoutes] = useState<FeatureRoute[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    if (userLoading) return;
    if (!isAdmin) return;
    void loadAll();
  }, [userLoading, isAdmin]);

  async function loadAll() {
    setLoading(true);
    try {
      const [settingsRes, routesRes, auditRes] = await Promise.all([
        supabase.from("storage_integration_settings").select("*").maybeSingle(),
        supabase.from("storage_feature_routes").select("*").order("feature_label"),
        supabase
          .from("storage_audit_logs")
          .select("id, created_at, event_type, provider, message, error_code")
          .order("created_at", { ascending: false })
          .limit(50),
      ]);
      setSettings((settingsRes.data as IntegrationSettings | null) ?? null);
      setRoutes((routesRes.data as FeatureRoute[]) ?? []);
      setAudit((auditRes.data as AuditRow[]) ?? []);
    } catch (err) {
      console.error("[storage-onedrive] load failed", err);
      toast.error("Não foi possível carregar as configurações de armazenamento.");
    } finally {
      setLoading(false);
    }
  }

  async function ensureSettingsRow(): Promise<IntegrationSettings | null> {
    if (settings) return settings;
    const { data, error } = await supabase
      .from("storage_integration_settings")
      .insert({ provider: "onedrive", status: "disconnected", fallback_mode: "system_default" })
      .select("*")
      .single();
    if (error) {
      toast.error("Falha ao inicializar configurações.");
      return null;
    }
    setSettings(data as IntegrationSettings);
    return data as IntegrationSettings;
  }

  async function updateFallback(mode: "disabled" | "system_default") {
    const row = await ensureSettingsRow();
    if (!row) return;
    const { error } = await supabase
      .from("storage_integration_settings")
      .update({ fallback_mode: mode })
      .eq("id", row.id);
    if (error) {
      toast.error("Não foi possível salvar o fallback.");
      return;
    }
    setSettings({ ...row, fallback_mode: mode });
    toast.success("Fallback atualizado.");
  }

  async function updateRoute(route: FeatureRoute, patch: Partial<FeatureRoute>) {
    setSavingId(route.id);
    const next = { ...route, ...patch };
    const { error } = await supabase
      .from("storage_feature_routes")
      .update({
        provider: next.provider,
        folder_template: next.folder_template,
        enabled: next.enabled,
      })
      .eq("id", route.id);
    setSavingId(null);
    if (error) {
      toast.error("Falha ao salvar roteamento.");
      return;
    }
    setRoutes((prev) => prev.map((r) => (r.id === route.id ? next : r)));
    invalidateStorageRouteCache();
    toast.success(`Roteamento de "${route.feature_label}" atualizado.`);
  }

  const statusBadge = useMemo(() => {
    if (!FLAG_ON) {
      return (
        <Badge variant="secondary" className="gap-1">
          <Info className="h-3 w-3" /> Integração desativada por flag
        </Badge>
      );
    }
    const status = settings?.status ?? "disconnected";
    if (status === "connected") {
      return (
        <Badge className="gap-1 bg-emerald-600 hover:bg-emerald-600">
          <ShieldCheck className="h-3 w-3" /> Conectado
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="gap-1">
        <AlertTriangle className="h-3 w-3" /> Não conectado
      </Badge>
    );
  }, [settings, FLAG_ON]);

  if (userLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!isAdmin) {
    return (
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Acesso restrito</CardTitle>
          <CardDescription>
            Apenas administradores podem configurar o armazenamento OneDrive.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate("/configuracoes")}>
          <ArrowLeft className="mr-1 h-4 w-4" /> Voltar
        </Button>
        <div className="flex items-center gap-2">
          <Cloud className="h-5 w-5 text-primary" />
          <h1 className="text-2xl font-semibold">OneDrive / Armazenamento</h1>
        </div>
        <div className="ml-auto">{statusBadge}</div>
      </div>

      {!FLAG_ON && (
        <Card className="border-amber-200/60 bg-amber-50 dark:bg-amber-950/30">
          <CardContent className="flex items-start gap-3 p-4 text-sm">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              A integração com OneDrive está <strong>desativada por feature flag</strong>{" "}
              (<code>VITE_ENABLE_ONEDRIVE_STORAGE</code>). Você pode configurar o roteamento
              aqui, mas até a flag ser ligada o sistema continuará salvando todos os anexos no
              storage padrão atual. Nada muda no funcionamento até a flag ser habilitada.
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="conexao" className="w-full">
        <TabsList>
          <TabsTrigger value="conexao">Conexão</TabsTrigger>
          <TabsTrigger value="roteamento">Roteamento</TabsTrigger>
          <TabsTrigger value="logs">Logs</TabsTrigger>
        </TabsList>

        <TabsContent value="conexao" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Conexão OneDrive</CardTitle>
              <CardDescription>
                A conexão é gerenciada pelo conector da Lovable. Tokens nunca são expostos ao
                navegador.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <Label>Status</Label>
                  <div className="mt-1">{statusBadge}</div>
                </div>
                <div>
                  <Label>Conta vinculada</Label>
                  <Input
                    readOnly
                    value={settings?.account_label ?? "—"}
                    className="mt-1 bg-muted"
                  />
                </div>
                <div>
                  <Label>Tenant</Label>
                  <Input
                    readOnly
                    value={settings?.tenant_label ?? "—"}
                    className="mt-1 bg-muted"
                  />
                </div>
                <div>
                  <Label>Pasta raiz</Label>
                  <Input
                    readOnly
                    value={settings?.root_folder_path ?? "—"}
                    className="mt-1 bg-muted"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <Button
                  onClick={async () => {
                    const t = toast.loading("Verificando conexão com OneDrive...");
                    const { data, error } = await supabase.functions.invoke(
                      "onedrive-verify",
                      { body: {} },
                    );
                    toast.dismiss(t);
                    if (error || (data as any)?.error) {
                      toast.error(
                        `Falha: ${(data as any)?.error ?? error?.message ?? "desconhecido"}`,
                      );
                    } else {
                      toast.success(
                        `Conectado: ${(data as any)?.account_label ?? "OneDrive"}`,
                      );
                    }
                    void loadAll();
                  }}
                >
                  Verificar conexão
                </Button>
                <Button variant="ghost" onClick={() => void loadAll()} disabled={loading}>
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Atualizar
                </Button>
              </div>

              <div className="rounded-md border p-3">
                <Label>Fallback ao falhar OneDrive</Label>
                <div className="mt-2 flex items-center gap-3">
                  <Select
                    value={settings?.fallback_mode ?? "system_default"}
                    onValueChange={(v) => void updateFallback(v as any)}
                  >
                    <SelectTrigger className="w-72">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="system_default">
                        Cair para storage padrão do sistema
                      </SelectItem>
                      <SelectItem value="disabled">
                        Desativado (mostrar erro ao usuário)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="roteamento" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Roteamento por funcionalidade</CardTitle>
              <CardDescription>
                Defina onde cada tipo de arquivo será salvo. "Herda padrão" mantém o
                comportamento atual do sistema.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Funcionalidade</TableHead>
                    <TableHead className="w-48">Provider</TableHead>
                    <TableHead>Pasta (template)</TableHead>
                    <TableHead className="w-24">Ativa</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {routes.length === 0 && !loading && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground">
                        Nenhuma funcionalidade cadastrada.
                      </TableCell>
                    </TableRow>
                  )}
                  {routes.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">
                        {r.feature_label}
                        <div className="text-xs text-muted-foreground">{r.feature_key}</div>
                      </TableCell>
                      <TableCell>
                        <Select
                          value={r.provider}
                          onValueChange={(v) =>
                            void updateRoute(r, { provider: v as FeatureRoute["provider"] })
                          }
                          disabled={savingId === r.id}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="inherit">Herda padrão</SelectItem>
                            <SelectItem value="system_default">Storage do sistema</SelectItem>
                            <SelectItem value="onedrive">OneDrive</SelectItem>
                            <SelectItem value="disabled">Desativado</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Input
                          defaultValue={r.folder_template ?? ""}
                          placeholder="Chamados/{ano}/{numero_chamado}/Abertura"
                          onBlur={(e) => {
                            const v = e.target.value.trim();
                            if (v !== (r.folder_template ?? "")) {
                              void updateRoute(r, { folder_template: v || null });
                            }
                          }}
                        />
                      </TableCell>
                      <TableCell>
                        <Switch
                          checked={r.enabled}
                          onCheckedChange={(v) => void updateRoute(r, { enabled: v })}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="logs" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Eventos recentes</CardTitle>
              <CardDescription>Últimos 50 eventos de armazenamento.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-44">Quando</TableHead>
                    <TableHead className="w-44">Evento</TableHead>
                    <TableHead className="w-32">Provider</TableHead>
                    <TableHead>Mensagem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {audit.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground">
                        Nenhum evento registrado.
                      </TableCell>
                    </TableRow>
                  )}
                  {audit.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="text-xs">
                        {new Date(a.created_at).toLocaleString("pt-BR")}
                      </TableCell>
                      <TableCell className="text-xs font-mono">{a.event_type}</TableCell>
                      <TableCell className="text-xs">{a.provider ?? "—"}</TableCell>
                      <TableCell className="text-xs">
                        {a.error_code ? (
                          <span className="text-destructive">[{a.error_code}] </span>
                        ) : null}
                        {a.message ?? "—"}
                      </TableCell>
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
