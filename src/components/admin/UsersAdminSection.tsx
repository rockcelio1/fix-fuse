import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, ShieldCheck, Users, Search, CheckCircle2, XCircle, Lock, Unlock, Trash2, ThumbsUp } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { UserManagement } from "@/components/admin/UserManagement";
import { SYSTEM_MENUS, SYSTEM_ROLES, useUserMenuPermissions, useRoleMenuPermissions } from "@/hooks/use-menu-permissions";


interface ProfileRow {
  id: string;
  full_name: string | null;
  email: string;
  role: string | null;
  status: string | null;
}

/**
 * Painel administrativo "Usuários":
 *  - aba "Usuários do sistema": CRUD e gestão de papéis (reaproveita UserManagement existente)
 *  - aba "Permissões por menu": grade que liga/desliga acesso a cada menu do sistema
 *    de forma granular por usuário, com atualização em tempo real.
 */
export function UsersAdminSection() {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-primary" />
          <CardTitle>Usuários</CardTitle>
        </div>
        <CardDescription>
          Cadastre, edite ou remova usuários e ajuste as permissões de acesso aos menus do sistema.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="manage" className="w-full">
          <TabsList className="mb-4">
            <TabsTrigger value="manage">
              <Users className="h-4 w-4 mr-2" />
              Usuários do sistema
            </TabsTrigger>
            <TabsTrigger value="permissions">
              <ShieldCheck className="h-4 w-4 mr-2" />
              Permissões por menu
            </TabsTrigger>
            <TabsTrigger value="role-permissions">
              <ShieldCheck className="h-4 w-4 mr-2" />
              Permissões por perfil
            </TabsTrigger>
          </TabsList>

          <TabsContent value="manage">
            <UserManagement />
          </TabsContent>

          <TabsContent value="permissions">
            <MenuPermissionsManager />
          </TabsContent>

          <TabsContent value="role-permissions">
            <RolePermissionsManager />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

function MenuPermissionsManager() {
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [loadingProfiles, setLoadingProfiles] = useState(true);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [savingKey, setSavingKey] = useState<string | null>(null);

  // Bulk mode
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkIds, setBulkIds] = useState<Set<string>>(new Set());
  const [bulkSavingKey, setBulkSavingKey] = useState<string | null>(null);
  const [bulkResults, setBulkResults] = useState<
    { userId: string; name: string; email: string; ok: boolean; error?: string }[] | null
  >(null);

  // Deduplicação de e-mails
  const [dedupRunning, setDedupRunning] = useState(false);
  const [dedupProgress, setDedupProgress] = useState(0);
  const [dedupStatus, setDedupStatus] = useState<string>("");
  const [dedupSuccess, setDedupSuccess] = useState(false);
  const [dedupResult, setDedupResult] = useState<
    | {
        totalGroups: number;
        totalRemoved: number;
        results: { email: string; kept: string; removed: string[]; errors: string[] }[];
      }
    | null
  >(null);



  const { isAllowed, refresh } = useUserMenuPermissions(selectedUserId);

  const loadAll = async () => {
    setLoadingProfiles(true);
    const [profRes, partRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, email, role, status")
        .order("full_name", { ascending: true }),
      supabase
        .from("participants")
        .select("id, full_name, email, internal_role, is_active_system")
        .order("full_name", { ascending: true }),
    ]);

    if (profRes.error) {
      toast.error("Não foi possível carregar a lista de usuários.");
      setLoadingProfiles(false);
      return;
    }

    const profileRows: ProfileRow[] = (profRes.data ?? []) as ProfileRow[];
    const profileIds = new Set(profileRows.map((p) => p.id));

    const participantRows: ProfileRow[] = (partRes.data ?? [])
      .filter((p: any) => !profileIds.has(p.id))
      .map((p: any) => ({
        id: p.id,
        full_name: p.full_name,
        email: p.email,
        role: p.internal_role ?? "participante",
        status: p.is_active_system ? "active" : "inactive",
      }));

    const all = [...profileRows, ...participantRows].sort((a, b) =>
      (a.full_name ?? a.email ?? "").localeCompare(b.full_name ?? b.email ?? "")
    );
    setProfiles(all);
    setLoadingProfiles(false);
  };

  useEffect(() => {
    loadAll();
    const ch = supabase
      .channel("profiles:admin-perms")
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => loadAll())
      .on("postgres_changes", { event: "*", schema: "public", table: "participants" }, () => loadAll())
      .on("postgres_changes", { event: "*", schema: "public", table: "user_menu_permissions" }, () => refresh())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter(
      (p) =>
        (p.full_name ?? "").toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q)
    );
  }, [profiles, search]);

  const selected = profiles.find((p) => p.id === selectedUserId) || null;

  const toggleBulkId = (id: string) => {
    const next = new Set(bulkIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setBulkIds(next);
  };
  const selectAllVisible = (checked: boolean) => {
    if (checked) setBulkIds(new Set(filtered.map((p) => p.id)));
    else setBulkIds(new Set());
  };

  const togglePermission = async (menuKey: string, next: boolean) => {
    if (!selectedUserId) return;
    setSavingKey(menuKey);
    try {
      const { data: authData } = await supabase.auth.getUser();
      const actorId = authData?.user?.id ?? null;

      const { error } = await supabase
        .from("user_menu_permissions")
        .upsert(
          {
            user_id: selectedUserId,
            menu_key: menuKey,
            allowed: next,
            updated_by: actorId,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,menu_key" }
        );
      if (error) throw error;

      await supabase.from("user_audit_logs").insert({
        user_id: selectedUserId,
        action: "menu_permission_changed",
        description: `Menu "${menuKey}" ${next ? "liberado" : "bloqueado"} pelo administrador.`,
      }).then(() => {}, () => {});

      toast.success(`Permissão "${menuKey}" ${next ? "liberada" : "bloqueada"}.`);
      refresh();
    } catch (e: any) {
      toast.error(e?.message || "Falha ao atualizar permissão.");
    } finally {
      setSavingKey(null);
    }
  };

  const applyBulkPermission = async (menuKey: string, allowed: boolean) => {
    const ids = Array.from(bulkIds);
    if (ids.length === 0) {
      toast.error("Selecione ao menos um usuário.");
      return;
    }
    setBulkSavingKey(menuKey + ":" + (allowed ? "1" : "0"));
    setBulkResults(null);

    try {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { action: "bulk-update-menu-permissions", userIds: ids, menuKey, allowed },
      });
      if (error || !data?.success) {
        throw new Error(data?.error || error?.message || "Falha ao atualizar permissões em massa.");
      }

      const byId = new Map((data.results || []).map((r: any) => [String(r.userId), r]));
      const results = ids.map((uid) => {
        const u = profiles.find((p) => p.id === uid);
        const result = byId.get(uid) as any;
        return {
          userId: uid,
          name: u?.full_name || "(sem nome)",
          email: u?.email || "",
          ok: result ? result.ok !== false : true,
          error: result?.error,
        };
      });

      setBulkResults(results);
      refresh();
      const okCount = results.filter((r) => r.ok).length;
      const failCount = results.length - okCount;
      if (failCount === 0) {
        toast.success(`Permissão "${menuKey}" ${allowed ? "liberada" : "bloqueada"} para ${okCount} usuário(s).`);
      } else {
        toast.warning(`${okCount} aplicada(s), ${failCount} falha(s). Veja o resumo abaixo.`);
      }
    } catch (e: any) {
      const results = ids.map((uid) => {
        const u = profiles.find((p) => p.id === uid);
        return {
          userId: uid,
          name: u?.full_name || "(sem nome)",
          email: u?.email || "",
          ok: false,
          error: e?.message || "Falha ao atualizar permissão.",
        };
      });
      setBulkResults(results);
      toast.error(e?.message || "Falha ao atualizar permissões em massa.");
    } finally {
      setBulkSavingKey(null);
    }
  };

  const runDeleteDuplicates = async () => {
    setDedupRunning(true);
    setDedupResult(null);
    setDedupSuccess(false);
    setDedupProgress(5);
    setDedupStatus("Iniciando verificação...");

    // Progresso simulado enquanto a edge function processa
    const progressTimer = setInterval(() => {
      setDedupProgress((p) => (p < 90 ? p + Math.max(1, Math.round((90 - p) / 10)) : p));
    }, 400);
    const statusSteps = [
      "Carregando contas de autenticação...",
      "Carregando perfis e participantes...",
      "Agrupando e-mails duplicados...",
      "Removendo registros redundantes...",
      "Finalizando limpeza...",
    ];
    let stepIdx = 0;
    const statusTimer = setInterval(() => {
      setDedupStatus(statusSteps[Math.min(stepIdx, statusSteps.length - 1)]);
      stepIdx += 1;
    }, 900);

    try {
      // Chamada direta via fetch garantindo o token de autenticação do admin
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (!accessToken) throw new Error("Sessão expirada. Faça login novamente.");

      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/auth-v2`;
      const resp = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({ action: "delete-duplicate-emails" }),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.success) {
        throw new Error(data?.error || `Falha ao deletar e-mails duplicados (HTTP ${resp.status}).`);
      }

      setDedupProgress(100);
      setDedupStatus("Concluído com sucesso!");
      setDedupResult({
        totalGroups: data.totalGroups || 0,
        totalRemoved: data.totalRemoved || 0,
        results: data.results || [],
      });
      setDedupSuccess(true);
      if ((data.totalRemoved || 0) === 0) {
        toast.success("Nenhum e-mail duplicado encontrado.");
      } else {
        toast.success(
          `Removidos ${data.totalRemoved} registro(s) duplicado(s) em ${data.totalGroups} e-mail(is).`
        );
      }
      await loadAll();
      // Esconde o "joinha" depois de 2.5s
      setTimeout(() => setDedupSuccess(false), 2500);
    } catch (e: any) {
      setDedupStatus(e?.message || "Falha ao deletar e-mails duplicados.");
      toast.error(e?.message || "Falha ao deletar e-mails duplicados.");
    } finally {
      clearInterval(progressTimer);
      clearInterval(statusTimer);
      setDedupRunning(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 border rounded-lg bg-muted/20">

        <div className="flex items-center gap-3">
          <Switch
            id="bulk-mode"
            checked={bulkMode}
            onCheckedChange={(v) => {
              setBulkMode(v);
              setBulkIds(new Set());
              setBulkResults(null);
            }}
          />
          <Label htmlFor="bulk-mode" className="cursor-pointer text-sm">
            Modo em massa — selecionar vários usuários e aplicar a mesma permissão de menu a todos
          </Label>
        </div>
        {bulkMode && (
          <div className="text-xs text-muted-foreground">
            {bulkIds.size} usuário(s) selecionado(s)
          </div>
        )}
      </div>

      {/* Ação destrutiva: deletar e-mails duplicados */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 border rounded-lg bg-destructive/5 border-destructive/30">
        <div className="text-sm">
          <div className="font-semibold text-destructive flex items-center gap-2">
            <Trash2 className="h-4 w-4" /> Limpeza de e-mails duplicados
          </div>
          <div className="text-xs text-muted-foreground">
            Detecta e remove registros duplicados pelo mesmo e-mail, mantendo apenas um por endereço
            (preferência: conta com login ativo). O administrador raiz é sempre preservado.
          </div>
        </div>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" size="sm" disabled={dedupRunning}>
              {dedupRunning ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4 mr-2" />
              )}
              Deletar e-mails duplicados
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Confirmar limpeza de duplicados</AlertDialogTitle>
              <AlertDialogDescription>
                Esta ação irá apagar permanentemente os registros duplicados encontrados pelo mesmo
                e-mail (incluindo contas de autenticação extras, permissões e papéis vinculados).
                Apenas um registro por e-mail será mantido. Deseja continuar?
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={runDeleteDuplicates}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Sim, deletar duplicados
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      {(dedupRunning || (dedupProgress > 0 && dedupProgress < 100)) && (
        <div className="border rounded-md p-3 bg-background space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-foreground flex items-center gap-2">
              <Loader2 className="h-3 w-3 animate-spin text-primary" />
              {dedupStatus || "Processando..."}
            </span>
            <span className="text-muted-foreground tabular-nums">{dedupProgress}%</span>
          </div>
          <Progress value={dedupProgress} className="h-2" />
        </div>
      )}

      {dedupSuccess && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 backdrop-blur-sm animate-in fade-in"
          onClick={() => setDedupSuccess(false)}
        >
          <div className="flex flex-col items-center gap-4 p-8 rounded-2xl bg-card border shadow-2xl animate-in zoom-in-50">
            <div className="h-24 w-24 rounded-full bg-green-500/15 flex items-center justify-center">
              <ThumbsUp className="h-14 w-14 text-green-600" />
            </div>
            <div className="text-center">
              <div className="text-lg font-semibold">Processo concluído!</div>
              <div className="text-xs text-muted-foreground mt-1">
                Limpeza de e-mails duplicados finalizada com sucesso.
              </div>
            </div>
          </div>
        </div>
      )}



      {dedupResult && (
        <div className="border rounded-md p-3 bg-background">
          <div className="flex items-center justify-between mb-2">
            <h4 className="font-semibold text-sm">Resumo da limpeza</h4>
            <Button size="sm" variant="ghost" onClick={() => setDedupResult(null)}>
              Limpar
            </Button>
          </div>
          <div className="text-xs text-muted-foreground mb-2">
            {dedupResult.totalGroups} e-mail(is) duplicado(s) · {dedupResult.totalRemoved} registro(s)
            removido(s)
          </div>
          <div className="max-h-48 overflow-y-auto space-y-1">
            {dedupResult.results.length === 0 ? (
              <div className="text-xs text-muted-foreground">Nenhum duplicado encontrado.</div>
            ) : (
              dedupResult.results.map((r) => (
                <div
                  key={r.email}
                  className="flex items-center gap-2 text-xs px-2 py-1 rounded bg-muted/30"
                >
                  {r.errors.length === 0 ? (
                    <CheckCircle2 className="h-3 w-3 text-green-600 shrink-0" />
                  ) : (
                    <XCircle className="h-3 w-3 text-destructive shrink-0" />
                  )}
                  <span className="truncate flex-1">
                    <strong>{r.email}</strong>{" "}
                    <span className="text-muted-foreground">
                      — {r.removed.length} removido(s)
                    </span>
                  </span>
                  {r.errors.length > 0 && (
                    <span className="text-destructive truncate max-w-[40%]">
                      {r.errors.join("; ")}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}



      <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-4">
        {/* Lista de usuários */}
        <div className="border rounded-lg flex flex-col">
          <div className="p-3 border-b space-y-2">
            <div className="relative">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Buscar usuário..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9"
              />
            </div>
            {bulkMode && (
              <div className="flex items-center gap-2 text-xs">
                <Checkbox
                  id="select-all-visible"
                  checked={filtered.length > 0 && bulkIds.size === filtered.length}
                  onCheckedChange={(v) => selectAllVisible(!!v)}
                />
                <Label htmlFor="select-all-visible" className="cursor-pointer">
                  Selecionar todos os visíveis ({filtered.length})
                </Label>
              </div>
            )}
          </div>
          <div className="max-h-[480px] overflow-y-auto divide-y">
            {loadingProfiles ? (
              <div className="p-4 flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-4 text-sm text-muted-foreground">Nenhum usuário encontrado.</div>
            ) : (
              filtered.map((p) => {
                const active = !bulkMode && p.id === selectedUserId;
                const checked = bulkIds.has(p.id);
                return (
                  <div
                    key={p.id}
                    className={
                      "flex items-center gap-2 px-3 py-2 text-sm transition-colors " +
                      (active ? "bg-primary/10" : "hover:bg-muted/50")
                    }
                  >
                    {bulkMode ? (
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleBulkId(p.id)}
                      />
                    ) : null}
                    <button
                      type="button"
                      onClick={() => !bulkMode && setSelectedUserId(p.id)}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className={"truncate " + (active ? "text-primary font-semibold" : "")}>
                        {p.full_name || "(sem nome)"}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate">{p.email}</div>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Painel direito */}
        <div className="border rounded-lg p-4 space-y-4">
          {bulkMode ? (
            <>
              <div>
                <h3 className="font-semibold text-base flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  Permissões em massa
                </h3>
                <p className="text-xs text-muted-foreground">
                  Para cada menu, clique em <strong>Liberar</strong> ou <strong>Bloquear</strong> para aplicar a
                  permissão a todos os {bulkIds.size} usuários selecionados de uma só vez.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SYSTEM_MENUS.map((menu) => {
                  const allowKey = menu.key + ":1";
                  const blockKey = menu.key + ":0";
                  return (
                    <div
                      key={menu.key}
                      className="flex items-center justify-between gap-3 px-3 py-2 border rounded-md bg-muted/20"
                    >
                      <div className="min-w-0">
                        <Label className="font-semibold">{menu.label}</Label>
                        <div className="text-[11px] text-muted-foreground">
                          chave: <span className="font-mono">{menu.key}</span>
                          {menu.adminOnly && " · admin-only"}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={bulkIds.size === 0 || bulkSavingKey === allowKey}
                          onClick={() => applyBulkPermission(menu.key, true)}
                        >
                          {bulkSavingKey === allowKey ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Unlock className="h-3 w-3 mr-1" />
                          )}
                          Liberar
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={bulkIds.size === 0 || bulkSavingKey === blockKey}
                          onClick={() => applyBulkPermission(menu.key, false)}
                        >
                          {bulkSavingKey === blockKey ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Lock className="h-3 w-3 mr-1" />
                          )}
                          Bloquear
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {bulkResults && (
                <div className="border rounded-md p-3 bg-background">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-semibold text-sm">Resumo da última operação</h4>
                    <Button size="sm" variant="ghost" onClick={() => setBulkResults(null)}>
                      Limpar
                    </Button>
                  </div>
                  <div className="text-xs text-muted-foreground mb-2">
                    {bulkResults.filter((r) => r.ok).length} sucesso(s) ·{" "}
                    {bulkResults.filter((r) => !r.ok).length} falha(s)
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-1">
                    {bulkResults.map((r) => (
                      <div
                        key={r.userId}
                        className="flex items-center gap-2 text-xs px-2 py-1 rounded bg-muted/30"
                      >
                        {r.ok ? (
                          <CheckCircle2 className="h-3 w-3 text-green-600 shrink-0" />
                        ) : (
                          <XCircle className="h-3 w-3 text-destructive shrink-0" />
                        )}
                        <span className="truncate flex-1">
                          {r.name} <span className="text-muted-foreground">({r.email})</span>
                        </span>
                        {!r.ok && (
                          <span className="text-destructive truncate max-w-[40%]">{r.error}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : !selected ? (
            <div className="flex items-center justify-center h-full min-h-[280px] text-sm text-muted-foreground">
              Selecione um usuário para configurar suas permissões.
            </div>
          ) : (
            <>
              <div>
                <h3 className="font-semibold text-base">{selected.full_name || selected.email}</h3>
                <p className="text-xs text-muted-foreground">
                  {selected.email} · papel: <span className="font-mono">{selected.role || "—"}</span>
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SYSTEM_MENUS.map((menu) => {
                  const checked = isAllowed(menu);
                  const disabled = savingKey === menu.key;
                  return (
                    <div
                      key={menu.key}
                      className="flex items-center justify-between gap-3 px-3 py-2 border rounded-md bg-muted/20"
                    >
                      <div className="min-w-0">
                        <Label className="font-semibold cursor-pointer">{menu.label}</Label>
                        <div className="text-[11px] text-muted-foreground">
                          chave: <span className="font-mono">{menu.key}</span>
                          {menu.adminOnly && " · admin-only"}
                        </div>
                      </div>
                      <Switch
                        checked={checked}
                        disabled={disabled}
                        onCheckedChange={(v) => togglePermission(menu.key, v)}
                      />
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                Todas as permissões de menu podem ser liberadas ou bloqueadas para qualquer usuário, incluindo as
                marcadas como <em>admin-only</em>. Alterações aparecem instantaneamente no sidebar do usuário (em
                tempo real).
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function RolePermissionsManager() {
  const { isAllowed, refresh, loading } = useRoleMenuPermissions();
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const togglePerm = async (role: string, menuKey: string, next: boolean) => {
    const k = `${role}:${menuKey}`;
    setSavingKey(k);
    try {
      const { data: authData } = await supabase.auth.getUser();
      const actorId = authData?.user?.id ?? null;
      const { error } = await (supabase as any)
        .from("role_menu_permissions")
        .upsert(
          {
            role,
            menu_key: menuKey,
            allowed: next,
            updated_by: actorId,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "role,menu_key" }
        );
      if (error) throw error;
      toast.success(
        `Perfil "${role}" ${next ? "liberado" : "bloqueado"} para o menu "${menuKey}".`
      );
      refresh();
    } catch (e: any) {
      toast.error(e?.message || "Falha ao atualizar permissão do perfil.");
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border bg-muted/30 p-4">
        <h3 className="text-sm font-bold flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-primary" />
          Permissões padrão por perfil de usuário
        </h3>
        <p className="text-xs text-muted-foreground mt-1">
          Defina, para cada perfil, quais menus do sistema ficam visíveis por padrão. Usuários
          herdam essas permissões automaticamente; ajustes individuais feitos na aba
          "Permissões por menu" sempre têm prioridade.
        </p>
      </div>

      {loading ? (
        <div className="py-10 text-center">
          <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary opacity-60" />
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="text-left font-bold px-3 py-2 sticky left-0 bg-muted/50">Menu</th>
                {SYSTEM_ROLES.map((r) => (
                  <th key={r.value} className="text-center font-bold px-3 py-2 whitespace-nowrap">
                    {r.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SYSTEM_MENUS.map((menu) => (
                <tr key={menu.key} className="border-t border-border">
                  <td className="px-3 py-2 sticky left-0 bg-background font-medium">
                    {menu.label}
                    {menu.adminOnly && (
                      <span className="ml-2 text-[10px] uppercase font-black text-muted-foreground">
                        admin-only
                      </span>
                    )}
                  </td>
                  {SYSTEM_ROLES.map((r) => {
                    const allowed = isAllowed(r.value, menu);
                    const k = `${r.value}:${menu.key}`;
                    const isSaving = savingKey === k;
                    const isAdminRole = r.value === "administrador";
                    return (
                      <td key={r.value} className="text-center px-3 py-2">
                        <div className="flex items-center justify-center gap-2">
                          <Switch
                            checked={allowed}
                            disabled={isSaving || isAdminRole}
                            onCheckedChange={(val) => togglePerm(r.value, menu.key, val)}
                          />
                          {isSaving && <Loader2 className="h-3 w-3 animate-spin" />}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-muted-foreground italic">
        O perfil <strong>Administrador</strong> sempre tem acesso a todos os menus e não pode ser
        bloqueado por este painel.
      </p>
    </div>
  );
}

export default UsersAdminSection;


