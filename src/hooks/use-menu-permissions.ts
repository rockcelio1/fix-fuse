import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";

export interface MenuItemDefinition {
  key: string;
  label: string;
  /** Marca o item como restrito a administradores por padrão. */
  adminOnly?: boolean;
}

/**
 * Catálogo de menus do sidebar do sistema. Mantemos aqui para que tanto
 * a renderização do sidebar quanto a tela de gerenciamento de permissões
 * leiam da mesma fonte da verdade.
 */
export const SYSTEM_MENUS: MenuItemDefinition[] = [
  { key: "dashboard", label: "Dashboard" },
  { key: "chamados", label: "Chamados" },
  { key: "avaliacoes", label: "Avaliações", adminOnly: true },
  { key: "email", label: "E-mail", adminOnly: true },
  { key: "saude_backup", label: "Saúde & Backup", adminOnly: true },
  { key: "saude_db", label: "Saúde do Banco", adminOnly: true },
  { key: "consistencia", label: "Consistência", adminOnly: true },
  { key: "relatorios", label: "Relatórios", adminOnly: true },
  { key: "relatorios_erro", label: "Relatórios de Erro", adminOnly: true },
  { key: "fila_distribuicao", label: "Fila de Distribuição", adminOnly: true },
  { key: "monitor_notif", label: "Monitor Notificações", adminOnly: true },
  { key: "config_notif", label: "Avisos & Alertas", adminOnly: true },
  { key: "templates_notif", label: "Templates de Notificação", adminOnly: true },
  { key: "ativos", label: "Ativos" },
  { key: "conhecimento", label: "Conhecimento" },
  { key: "auditoria_seguranca", label: "Auditoria de Segurança", adminOnly: true },
  { key: "configuracoes", label: "Configurações" },
];

interface MenuPermissionRow {
  user_id: string;
  menu_key: string;
  allowed: boolean;
}

/**
 * Permissões de menu do usuário autenticado. Lê de `user_menu_permissions`
 * em tempo real. Quando o usuário NÃO possui registro para um menu, mantemos
 * a regra padrão (acesso total respeitando `adminOnly`).
 */
export function useCurrentUserMenuPermissions() {
  const { user, role } = useCurrentUser();
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [roleOverrides, setRoleOverrides] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!user?.id) return;
    let active = true;

    const fetchPerms = async () => {
      const { data } = await supabase
        .from("user_menu_permissions")
        .select("menu_key, allowed")
        .eq("user_id", user.id);
      if (!active) return;
      const next: Record<string, boolean> = {};
      (data ?? []).forEach((row: any) => {
        next[row.menu_key] = row.allowed;
      });
      setOverrides(next);
    };

    const fetchRolePerms = async () => {
      if (!role) {
        setRoleOverrides({});
        return;
      }
      const { data } = await (supabase as any)
        .from("role_menu_permissions")
        .select("menu_key, allowed")
        .eq("role", role);
      if (!active) return;
      const next: Record<string, boolean> = {};
      (data ?? []).forEach((row: any) => {
        next[row.menu_key] = row.allowed;
      });
      setRoleOverrides(next);
    };

    fetchPerms();
    fetchRolePerms();
    const ch = supabase
      .channel(`ump:${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "user_menu_permissions",
          filter: `user_id=eq.${user.id}`,
        },
        () => fetchPerms()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "role_menu_permissions" },
        () => fetchRolePerms()
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(ch);
    };
  }, [user?.id, role]);

  const isAdmin = role === "administrador";
  const canSee = (menu: MenuItemDefinition): boolean => {
    if (isAdmin) return true;
    // Override de usuário tem prioridade máxima
    if (menu.key in overrides) return overrides[menu.key];
    // Em seguida aplica a permissão configurada para o perfil
    if (menu.key in roleOverrides) return roleOverrides[menu.key];
    // Padrão final: respeita adminOnly
    if (menu.adminOnly) return false;
    return true;
  };

  return { canSee, overrides, roleOverrides, isAdmin };
}

/** Lê todas as permissões de um determinado usuário (usado pelo admin). */
export function useUserMenuPermissions(targetUserId: string | null) {
  const [rows, setRows] = useState<MenuPermissionRow[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    if (!targetUserId) {
      setRows([]);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from("user_menu_permissions")
      .select("user_id, menu_key, allowed")
      .eq("user_id", targetUserId);
    if (!error) setRows((data as MenuPermissionRow[]) ?? []);
    setLoading(false);
  };

  useEffect(() => {
    refresh();
    if (!targetUserId) return;
    const ch = supabase
      .channel(`ump-admin:${targetUserId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "user_menu_permissions",
          filter: `user_id=eq.${targetUserId}`,
        },
        () => refresh()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [targetUserId]);

  const isAllowed = (menu: MenuItemDefinition): boolean => {
    const row = rows.find((r) => r.menu_key === menu.key);
    if (row) return row.allowed;
    return !menu.adminOnly; // default: permitido se não for adminOnly
  };

  return { rows, loading, isAllowed, refresh };
}

export const SYSTEM_ROLES: { value: string; label: string }[] = [
  { value: "administrador", label: "Administrador" },
  { value: "coordenador", label: "Coordenador" },
  { value: "tecnico", label: "Técnico" },
  { value: "solicitante", label: "Solicitante" },
];

interface RoleMenuRow { role: string; menu_key: string; allowed: boolean; }

/** Lê e gerencia permissões de menu por perfil (usado pelo admin). */
export function useRoleMenuPermissions() {
  const [rows, setRows] = useState<RoleMenuRow[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    setLoading(true);
    const { data, error } = await (supabase as any)
      .from("role_menu_permissions")
      .select("role, menu_key, allowed");
    if (!error) setRows((data as RoleMenuRow[]) ?? []);
    setLoading(false);
  };

  useEffect(() => {
    refresh();
    const ch = supabase
      .channel("rmp-admin")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "role_menu_permissions" },
        () => refresh()
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  const isAllowed = (role: string, menu: MenuItemDefinition): boolean => {
    const row = rows.find((r) => r.role === role && r.menu_key === menu.key);
    if (row) return row.allowed;
    if (role === "administrador") return true;
    return !menu.adminOnly;
  };

  return { rows, loading, isAllowed, refresh };
}
