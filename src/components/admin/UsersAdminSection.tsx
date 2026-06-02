import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, ShieldCheck, Users, Search, CheckCircle2, XCircle, Lock, Unlock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { UserManagement } from "@/components/admin/UserManagement";
import { SYSTEM_MENUS, useUserMenuPermissions } from "@/hooks/use-menu-permissions";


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
          </TabsList>

          <TabsContent value="manage">
            <UserManagement />
          </TabsContent>

          <TabsContent value="permissions">
            <MenuPermissionsManager />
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

    // Inclui participantes importados que ainda não viraram profile,
    // para que apareçam na tela de permissões por menu.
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
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "profiles" },
        () => loadAll()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "participants" },
        () => loadAll()
      )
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

  const togglePermission = async (menuKey: string, next: boolean) => {
    if (!selectedUserId) return;
    setSavingKey(menuKey);
    try {
      const { data: existing } = await supabase
        .from("user_menu_permissions")
        .select("id")
        .eq("user_id", selectedUserId)
        .eq("menu_key", menuKey)
        .maybeSingle();

      const { data: authData } = await supabase.auth.getUser();
      const actorId = authData?.user?.id ?? null;

      if (existing) {
        const { error } = await supabase
          .from("user_menu_permissions")
          .update({ allowed: next, updated_at: new Date().toISOString(), updated_by: actorId })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("user_menu_permissions").insert({
          user_id: selectedUserId,
          menu_key: menuKey,
          allowed: next,
          updated_by: actorId,
        });
        if (error) throw error;
      }
      toast.success(`Permissão "${menuKey}" ${next ? "liberada" : "bloqueada"}.`);
      refresh();
    } catch (e: any) {
      toast.error(e?.message || "Falha ao atualizar permissão.");
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4">
      {/* Lista de usuários */}
      <div className="border rounded-lg flex flex-col">
        <div className="p-3 border-b">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar usuário..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
        </div>
        <div className="max-h-[420px] overflow-y-auto divide-y">
          {loadingProfiles ? (
            <div className="p-4 flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-4 text-sm text-muted-foreground">Nenhum usuário encontrado.</div>
          ) : (
            filtered.map((p) => {
              const active = p.id === selectedUserId;
              return (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => setSelectedUserId(p.id)}
                  className={
                    "w-full text-left px-3 py-2 text-sm transition-colors " +
                    (active ? "bg-primary/10 text-primary font-semibold" : "hover:bg-muted/50")
                  }
                >
                  <div className="truncate">{p.full_name || "(sem nome)"}</div>
                  <div className="text-[11px] text-muted-foreground truncate">{p.email}</div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Matriz de permissões */}
      <div className="border rounded-lg p-4">
        {!selected ? (
          <div className="flex items-center justify-center h-full min-h-[280px] text-sm text-muted-foreground">
            Selecione um usuário para configurar suas permissões.
          </div>
        ) : (
          <>
            <div className="mb-4">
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
            <p className="text-xs text-muted-foreground mt-4">
              Todas as permissões de menu podem ser liberadas ou bloqueadas para qualquer usuário, incluindo as marcadas como <em>admin-only</em>. Alterações aparecem instantaneamente no sidebar do usuário (em tempo real).
            </p>

          </>
        )}
      </div>
    </div>
  );
}

export default UsersAdminSection;
