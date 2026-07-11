import { useState, useMemo, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { escapeCsvCell } from "@/lib/security/sanitize";

// 🔒 Gera senha temporária aleatória forte (16 chars, com maiúscula, minúscula, dígito e símbolo)
// para evitar senhas padrão hardcoded. Cada usuário criado/redefinido recebe uma senha
// única, e `force_password_change` obriga troca no primeiro acesso.
function generateTempPassword(length = 16): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%&*?";
  const all = upper + lower + digits + symbols;
  const random = (max: number) => {
    const bytes = new Uint32Array(1);
    crypto.getRandomValues(bytes);
    return bytes[0] % max;
  };
  const pick = (s: string) => s[random(s.length)];
  const required = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  const rest = Array.from({ length: Math.max(0, length - required.length) }, () => pick(all));
  return [...required, ...rest].sort(() => random(3) - 1).join("");
}

const PASSWORD_BLOCKED_MESSAGE =
  "A senha escolhida foi recusada por segurança porque é comum, previsível ou já apareceu em vazamentos públicos. Gere uma nova senha temporária automática ou crie outra senha forte e diferente.";

const normalizePasswordResetMessage = (message?: string, fallback = "Falha ao redefinir senha.") => {
  const raw = String(message || "").trim();
  if (!raw) return fallback;
  if (/weak|easy to guess|known to be weak|pwned|leaked|fraca|vazamentos públicos/i.test(raw)) {
    return PASSWORD_BLOCKED_MESSAGE;
  }
  return raw;
};

import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuLabel, 
  DropdownMenuSeparator, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";
import { 
  Dialog, 
  DialogContent, 
  DialogDescription, 
  DialogHeader, 
  DialogTitle,
  DialogFooter
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
  MoreHorizontal, 
  Search, 
  UserCog, 
  History, 
  Mail, 
  Ban, 
  CheckCircle, 
  UserMinus, 
  RefreshCw,
  Edit2,
  Download,
  Lock,
  ArrowUpDown,
  Plus,
  Trash2,
  ShieldCheck,
  UserPlus,
  ThumbsUp,
  FileDown,
  FileText,
  Filter,
  Eye
} from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { PasswordRequirements, isPasswordValid } from "@/components/auth/PasswordRequirements";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";


const LOCKED_ADMIN_EMAIL = "cpd@facom.com.br";

type BulkProgress = {
  active: boolean;
  current: number;
  total: number;
  done: boolean;
  ok: number;
  fail: number;
  label: string;
};
type BulkItemResult = { userId: string; name: string; email: string; ok: boolean; error?: string; rid?: string };
const initialBulkProgress: BulkProgress = {
  active: false, current: 0, total: 0, done: false, ok: 0, fail: 0, label: "",
};

export function UserManagement() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({ full_name: "", email: "", phone: "", job_title: "", status: "active", role: "solicitante" });
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [newPasswordManual, setNewPasswordManual] = useState(generateTempPassword());
  const [forceChangeManual, setForceChangeManual] = useState(true);
  const [isAuditOpen, setIsAuditOpen] = useState(false);
  const [auditFilterPasswordOnly, setAuditFilterPasswordOnly] = useState(false);
  const [auditDetail, setAuditDetail] = useState<any | null>(null);


  const [isExporting, setIsExporting] = useState(false);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isBulkRoleDialogOpen, setIsBulkRoleDialogOpen] = useState(false);
  const [bulkSelectedRole, setBulkSelectedRole] = useState<string>("");
  const [isBulkResetPasswordOpen, setIsBulkResetPasswordOpen] = useState(false);
  const [bulkResetPassword, setBulkResetPassword] = useState(generateTempPassword());
  const [bulkResetForceChange, setBulkResetForceChange] = useState(true);
  const [isBulkConfirmEmailOpen, setIsBulkConfirmEmailOpen] = useState(false);
  const [isBulkBlockOpen, setIsBulkBlockOpen] = useState(false);
  const [isBulkInactivateOpen, setIsBulkInactivateOpen] = useState(false);
  const [isBulkForcePwdOpen, setIsBulkForcePwdOpen] = useState(false);
  const [isBulkEditOpen, setIsBulkEditOpen] = useState(false);
  const [bulkEditForm, setBulkEditForm] = useState<{ job_title: string; phone: string; status: string; applyJobTitle: boolean; applyPhone: boolean; applyStatus: boolean }>({
    job_title: "",
    phone: "",
    status: "active",
    applyJobTitle: false,
    applyPhone: false,
    applyStatus: false,
  });
  const [isBulkHistoryOpen, setIsBulkHistoryOpen] = useState(false);
  const [bulkHistoryLogs, setBulkHistoryLogs] = useState<any[]>([]);
  const [bulkHistoryLoading, setBulkHistoryLoading] = useState(false);
  const [isBulkProcessing, setIsBulkProcessing] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<BulkProgress>(initialBulkProgress);
  const [bulkResultDetails, setBulkResultDetails] = useState<BulkItemResult[] | null>(null);
  
  
  // Selection state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Filters (email type / domain / sort)
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterDomain, setFilterDomain] = useState<string>("all");
  const [filterConfirmed, setFilterConfirmed] = useState<string>("all");
  const [emailSortOrder, setEmailSortOrder] = useState<string>("none");

  // Bulk activate / deactivate / delete dialogs
  const [isBulkActivateOpen, setIsBulkActivateOpen] = useState(false);
  const [isBulkDeactivateOpen, setIsBulkDeactivateOpen] = useState(false);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);

  // Sorting state
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: "asc" | "desc" } | null>(null);
  
  // Resizing state
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>({
    selection: 40,
    full_name: 200,
    email: 220,
    role: 140,
    status: 120,
    email_confirmed: 140,
    last_login_at: 150,
    actions: 80,
  });

  const [newUser, setNewUser] = useState({
    full_name: "",
    email: "",
    password: generateTempPassword(),
    role: "solicitante"
  });

  const handleSort = (key: string) => {
    let direction: "asc" | "desc" = "asc";
    if (sortConfig && sortConfig.key === key && sortConfig.direction === "asc") {
      direction = "desc";
    }
    setSortConfig({ key, direction });
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked && filteredUsers) {
      setSelectedIds(new Set(filteredUsers.map(u => u.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleSelectOne = (id: string, checked: boolean) => {
    const next = new Set(selectedIds);
    if (checked) {
      next.add(id);
    } else {
      next.delete(id);
    }
    setSelectedIds(next);
  };

  const startResizing = (key: string, e: React.MouseEvent) => {
    const startX = e.clientX;
    const startWidth = columnWidths[key];
    
    const onMouseMove = (moveEvent: MouseEvent) => {
      const currentX = moveEvent.clientX;
      const newWidth = Math.max(50, startWidth + (currentX - startX));
      setColumnWidths(prev => ({ ...prev, [key]: newWidth }));
    };
    
    const onMouseUp = () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    };
    
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  };

  const handleCreateUser = async () => {
    try {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { 
          action: "create-user", 
          email: newUser.email,
          fullName: newUser.full_name,
          password: newUser.password,
          role: newUser.role
        },
      });

      if (error || !data.success) throw new Error(data?.error || "Erro ao criar usuário.");

      toast.success("Usuário criado com sucesso!");
      setIsCreateDialogOpen(false);
      setNewUser({ full_name: "", email: "", password: generateTempPassword(), role: "solicitante" });
      refetch();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    const target = (users || []).find((u: any) => u.id === userId);
    if ((target?.email || "").toLowerCase() === LOCKED_ADMIN_EMAIL) {
      toast.error(`O administrador raiz ${LOCKED_ADMIN_EMAIL} não pode ser excluído.`);
      return;
    }
    if (!confirm("Tem certeza que deseja excluir permanentemente este usuário?")) return;
    try {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { action: "delete-user", userId },
      });
      if (error || !data.success) throw new Error(data?.error || "Erro ao excluir usuário.");
      toast.success("Usuário excluído com sucesso.");
      refetch();
    } catch (error: any) {
      toast.error(error.message);
    }
  };


  // Executa uma ação em massa chamando o backend uma vez por usuário,
  // atualizando barra de progresso em tempo real.
  const runBulk = async (
    ids: string[],
    label: string,
    perUser: (userId: string) => Promise<void>
  ) => {
    setIsBulkProcessing(true);
    setBulkProgress({ active: true, current: 0, total: ids.length, done: false, ok: 0, fail: 0, label });
    let ok = 0, fail = 0;
    for (const id of ids) {
      try {
        await perUser(id);
        ok++;
      } catch {
        fail++;
      }
      setBulkProgress((p) => ({ ...p, current: p.current + 1, ok, fail }));
    }
    setBulkProgress((p) => ({ ...p, done: true, active: false }));
    setIsBulkProcessing(false);
    refetch();
    return { ok, fail };
  };

  const resetBulkProgress = () => {
    setBulkProgress(initialBulkProgress);
    setBulkResultDetails(null);
  };

  const buildBulkResultDetails = (ids: string[], results: any[] = []): BulkItemResult[] => {
    const byId = new Map<string, any>();
    results.forEach((r: any) => {
      if (r?.userId) byId.set(String(r.userId), r);
      if (r?.originalUserId) byId.set(String(r.originalUserId), r);
    });
    return ids.map((id) => {
      const u = (users || []).find((x: any) => x.id === id);
      const result = byId.get(id);
      return {
        userId: id,
        name: u?.full_name || "(sem nome)",
        email: u?.email || "",
        ok: result ? result.ok !== false : true,
        error: result?.error ? normalizePasswordResetMessage(result.error) : undefined,
        rid: result?.rid,
      };
    });
  };

  const getBulkFailureMessage = (data: any, fallback = "Falha ao redefinir senha.") => {
    const resultError = Array.isArray(data?.results)
      ? data.results.find((r: any) => r?.ok === false)?.error
      : null;
    return normalizePasswordResetMessage(data?.firstError || data?.error || resultError, fallback);
  };

  const getBulkRequestId = (data: any) => {
    const resultRid = Array.isArray(data?.results)
      ? data.results.find((r: any) => r?.rid)?.rid
      : null;
    return data?.rid || resultRid || null;
  };

  const getSelectedExportedUserIds = () => Array.from(selectedIds).filter((id) => {
    const user = (users || []).find((x: any) => x.id === id);
    return user && !user.is_participant_only;
  });

  const ensureHasExportedUsers = (ids: string[], actionLabel: string) => {
    if (ids.length > 0) return true;
    toast.error(`Nenhum usuário exportado selecionado para ${actionLabel}. Exporte o participante antes de executar esta ação.`);
    return false;
  };

  const updateUsersCacheForRole = (ids: string[], role: string) => {
    const idSet = new Set(ids);
    queryClient.setQueryData(["admin_users_full"], (old: any) =>
      Array.isArray(old)
        ? old.map((u: any) =>
            idSet.has(u.id)
              ? { ...u, role, user_roles: [{ role }] }
              : u
          )
        : old
    );
  };

  const handleBulkUpdateRole = async () => {
    if (!bulkSelectedRole || selectedIds.size === 0) return;
    // Filtra o admin raiz quando o novo papel for diferente de administrador.
    const ids = Array.from(selectedIds).filter((id) => {
      if (bulkSelectedRole === "administrador") return true;
      const u = (users || []).find((x: any) => x.id === id);
      return (u?.email || "").toLowerCase() !== LOCKED_ADMIN_EMAIL;
    });
    if (ids.length === 0) {
      toast.error("Nenhum usuário elegível para esta alteração.");
      return;
    }
    setIsBulkProcessing(true);
    setBulkProgress({ active: true, current: 0, total: ids.length, done: false, ok: 0, fail: 0, label: "Alterando perfis em massa..." });
    setBulkResultDetails(null);
    updateUsersCacheForRole(ids, bulkSelectedRole);
    try {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { action: "bulk-update-roles", userIds: ids, role: bulkSelectedRole },
      });
      if (error || !data?.success) {
        throw new Error(data?.error || error?.message || "Falha na alteração em massa.");
      }
      const ok = Number(data.updated || 0);
      const total = Number(data.total || ids.length);
      const fail = total - ok;
      setBulkResultDetails(buildBulkResultDetails(ids, data.results || []));
      setBulkProgress({ active: false, current: total, total, done: true, ok, fail, label: "Alterando perfis em massa..." });
      toast.success(`${ok} perfil(is) atualizado(s)${fail ? `, ${fail} falha(s)` : ""}.`);
    } catch (e: any) {
      setBulkResultDetails(buildBulkResultDetails(ids, ids.map((id) => ({ userId: id, ok: false, error: e?.message || "Falha ao alterar perfil." }))));
      setBulkProgress((p) => ({ ...p, active: false, done: true, fail: ids.length }));
      toast.error(e?.message || "Falha ao alterar perfis em massa.");
    } finally {
      setIsBulkProcessing(false);
      refetch();
    }
  };

  const handleBulkResetPassword = async () => {
    if (selectedIds.size === 0) return;
    if (!isPasswordValid(bulkResetPassword)) {
      toast.error("A senha temporária deve ter no mínimo 8 caracteres, uma letra maiúscula, um número e um caractere especial.");
      return;
    }
    const ids = Array.from(selectedIds);
    setIsBulkProcessing(true);
    setBulkResultDetails(null);
    setBulkProgress({ active: true, current: 0, total: ids.length, done: false, ok: 0, fail: 0, label: "Redefinindo senhas em massa..." });
    try {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: {
          action: "bulk-reset-password",
          userIds: ids,
          newPassword: bulkResetPassword,
          forcePasswordChange: bulkResetForceChange,
        },
      });
      if (error) throw new Error(error?.message || "Falha");
      const ok = Number(data.updated || 0);
      const total = Number(data.total || ids.length);
      const fail = total - ok;
      setBulkResultDetails(buildBulkResultDetails(ids, data.results || []));
      setBulkProgress({ active: false, current: total, total, done: true, ok, fail, label: "Redefinindo senhas em massa..." });
      const rid = getBulkRequestId(data);
      const reason = getBulkFailureMessage(data);
      if (!data?.success || ok === 0) {
        toast.error(
          `Nenhuma senha foi redefinida. Enviados: ${total} • Sucessos: 0 • Falhas: ${fail || total}. Motivo: ${reason} Gere uma nova senha temporária e tente novamente.${rid ? ` Código de auditoria: ${rid}.` : ""}`,
          { duration: 10000 }
        );
        return;
      }
      if (fail > 0) {
        toast.warning(
          `Redefinição parcial. Enviados: ${total} • Sucessos: ${ok} • Falhas: ${fail}. Motivo: ${reason} Gere uma nova senha temporária e tente novamente apenas para os usuários com falha.${rid ? ` Código de auditoria: ${rid}.` : ""}`,
          { duration: 10000 }
        );
      } else {
        toast.success(`${ok} de ${total} senha(s) redefinida(s) com sucesso.`, { duration: 5000 });
      }
    } catch (e: any) {
      const message = normalizePasswordResetMessage(e?.message, "Falha ao redefinir senha.");
      setBulkResultDetails(buildBulkResultDetails(ids, ids.map((id) => ({ userId: id, ok: false, error: message }))));
      setBulkProgress((p) => ({ ...p, active: false, done: true, fail: ids.length }));
      toast.error(`${message} Gere uma nova senha temporária e tente novamente.`);
    } finally {
      setIsBulkProcessing(false);
      refetch();
    }
  };

  const handleBulkConfirmEmail = async () => {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    setIsBulkProcessing(true);
    setBulkProgress({ active: true, current: 0, total: ids.length, done: false, ok: 0, fail: 0, label: "Confirmando e-mails internamente..." });
    try {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { action: "bulk-confirm-email", userIds: ids },
      });
      if (error || !data?.success) throw new Error(data?.error || error?.message || "Falha");
      const ok = Number(data.updated || 0);
      const total = Number(data.total || ids.length);
      setBulkResultDetails(buildBulkResultDetails(ids, data.results || []));
      setBulkProgress({ active: false, current: total, total, done: true, ok, fail: total - ok, label: "Confirmando e-mails internamente..." });
      const ridMsg = (data as any)?.rid ? ` RID: ${(data as any).rid}` : "";
      const failMsg = (data as any)?.firstError ? ` Motivo: ${(data as any).firstError}.${ridMsg}` : ridMsg;
      if (ok === 0 && total > 0) {
        toast.error(`Nenhum e-mail confirmado (${total} falha(s)).${failMsg}`);
      } else {
        toast.success(`${ok} e-mail(s) confirmado(s) internamente${total - ok ? `, ${total - ok} falha(s).${failMsg}` : ""}. Nenhum e-mail foi enviado.`);
      }
    } catch (e: any) {
      setBulkProgress((p) => ({ ...p, active: false, done: true, fail: ids.length }));
      toast.error(e?.message || "Falha ao confirmar e-mails.");
    } finally {
      setIsBulkProcessing(false);
      refetch();
    }
  };




  const handleBulkBlock = async () => {
    if (selectedIds.size === 0) return;
    // Não bloquear o admin raiz
    const ids = getSelectedExportedUserIds().filter((id) => {
      const u = (users || []).find((x: any) => x.id === id);
      return (u?.email || "").toLowerCase() !== LOCKED_ADMIN_EMAIL;
    });
    if (ids.length === 0) {
      toast.error("Nenhum usuário elegível para bloqueio.");
      return;
    }
    const { ok, fail } = await runBulk(ids, "Bloqueando usuários...", async (uid) => {
      const { error } = await supabase.from("profiles").update({ status: "blocked", is_active: false }).eq("id", uid);
      if (error) throw error;
      await supabase.from("user_audit_logs").insert({
        user_id: uid,
        action: "status_changed",
        description: "Usuário bloqueado em massa pelo administrador.",
      }).then(() => {}, () => {});
    });
    toast.success(`${ok} usuário(s) bloqueado(s)${fail ? `, ${fail} falha(s)` : ""}.`);
  };

  const handleBulkInactivate = async () => {
    if (selectedIds.size === 0) return;
    const ids = getSelectedExportedUserIds().filter((id) => {
      const u = (users || []).find((x: any) => x.id === id);
      return (u?.email || "").toLowerCase() !== LOCKED_ADMIN_EMAIL;
    });
    if (ids.length === 0) {
      toast.error("Nenhum usuário elegível para inativação.");
      return;
    }
    const { ok, fail } = await runBulk(ids, "Inativando usuários...", async (uid) => {
      const { error } = await supabase.from("profiles").update({ status: "inactive", is_active: false }).eq("id", uid);
      if (error) throw error;
      await supabase.from("user_audit_logs").insert({
        user_id: uid,
        action: "status_changed",
        description: "Usuário inativado em massa pelo administrador.",
      }).then(() => {}, () => {});
    });
    toast.success(`${ok} usuário(s) inativado(s)${fail ? `, ${fail} falha(s)` : ""}.`);
  };

  const handleBulkForcePasswordChange = async () => {
    if (selectedIds.size === 0) return;
    const ids = getSelectedExportedUserIds();
    if (!ensureHasExportedUsers(ids, "forçar troca de senha")) return;
    const { ok, fail } = await runBulk(ids, "Forçando troca de senha...", async (uid) => {
      const { error } = await supabase.from("profiles").update({ force_password_change: true }).eq("id", uid);
      if (error) throw error;
      await supabase.from("user_audit_logs").insert({
        user_id: uid,
        action: "force_password_change",
        description: "Troca de senha forçada em massa pelo administrador.",
      }).then(() => {}, () => {});
    });
    toast.success(`${ok} usuário(s) marcado(s) para troca de senha${fail ? `, ${fail} falha(s)` : ""}.`);
  };

  const handleBulkEdit = async () => {
    if (selectedIds.size === 0) return;
    const updates: Record<string, any> = {};
    if (bulkEditForm.applyJobTitle) updates.job_title = bulkEditForm.job_title.trim() || null;
    if (bulkEditForm.applyPhone) updates.phone = bulkEditForm.phone.trim() || null;
    if (bulkEditForm.applyStatus) updates.status = bulkEditForm.status;
    if (Object.keys(updates).length === 0) {
      toast.error("Selecione ao menos um campo para aplicar.");
      return;
    }
    const ids = getSelectedExportedUserIds();
    if (!ensureHasExportedUsers(ids, "editar em massa")) return;
    const { ok, fail } = await runBulk(ids, "Editando usuários...", async (uid) => {
      const isLocked = ((users || []).find((u: any) => u.id === uid)?.email || "").toLowerCase() === LOCKED_ADMIN_EMAIL;
      const finalUpdates = { ...updates };
      // Nunca desativar o admin raiz via edição em massa
      if (isLocked && (finalUpdates.status === "blocked" || finalUpdates.status === "inactive")) {
        delete finalUpdates.status;
      }
      if (Object.keys(finalUpdates).length === 0) return;
      const { error } = await supabase.from("profiles").update(finalUpdates as any).eq("id", uid);
      if (error) throw error;
      await supabase.from("user_audit_logs").insert({
        user_id: uid,
        action: "profile_updated",
        description: `Edição em massa: ${Object.keys(finalUpdates).join(", ")}`,
      }).then(() => {}, () => {});
    });
    toast.success(`${ok} usuário(s) atualizado(s)${fail ? `, ${fail} falha(s)` : ""}.`);
  };

  const handleBulkActivate = async () => {
    if (selectedIds.size === 0) return;
    const ids = getSelectedExportedUserIds();
    if (!ensureHasExportedUsers(ids, "ativar")) return;
    const { ok, fail } = await runBulk(ids, "Ativando usuários...", async (uid) => {
      const { error } = await supabase.from("profiles").update({ status: "active", is_active: true }).eq("id", uid);
      if (error) throw error;
      await supabase.from("user_audit_logs").insert({
        user_id: uid, action: "status_changed", description: "Ativado em massa.",
      }).then(() => {}, () => {});
    });
    toast.success(`${ok} usuário(s) ativado(s)${fail ? `, ${fail} falha(s)` : ""}.`);
  };

  const handleBulkDeactivate = async () => {
    if (selectedIds.size === 0) return;
    const ids = getSelectedExportedUserIds().filter((id) => {
      const u = (users || []).find((x: any) => x.id === id);
      if (!u) return false;
      if ((u.email || "").toLowerCase() === LOCKED_ADMIN_EMAIL) return false;
      return true;
    });
    if (!ensureHasExportedUsers(ids, "desativar")) return;
    const { ok, fail } = await runBulk(ids, "Desativando usuários...", async (uid) => {
      const { error } = await supabase.from("profiles").update({ status: "inactive", is_active: false }).eq("id", uid);
      if (error) throw error;
      await supabase.from("user_audit_logs").insert({
        user_id: uid, action: "status_changed", description: "Desativado em massa.",
      }).then(() => {}, () => {});
    });
    toast.success(`${ok} usuário(s) desativado(s)${fail ? `, ${fail} falha(s)` : ""}.`);
  };


  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    const ids = getSelectedExportedUserIds().filter((id) => {
      const u = (users || []).find((x: any) => x.id === id);
      if (!u) return false;
      if ((u.email || "").toLowerCase() === LOCKED_ADMIN_EMAIL) return false;
      return true;
    });
    if (!ensureHasExportedUsers(ids, "excluir")) return;
    const { ok, fail } = await runBulk(ids, "Excluindo usuários...", async (uid) => {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { action: "delete-user", userId: uid },
      });
      if (error || !data?.success) throw new Error(data?.error || error?.message || "Falha ao excluir.");
    });
    setSelectedIds(new Set());
    toast.success(`${ok} usuário(s) excluído(s)${fail ? `, ${fail} falha(s)` : ""}.`);
  };


  const loadBulkHistory = async () => {
    if (selectedIds.size === 0) return;
    setBulkHistoryLoading(true);
    try {
      const ids = Array.from(selectedIds);
      const { data, error } = await supabase
        .from("user_audit_logs")
        .select("*")
        .in("user_id", ids)
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      setBulkHistoryLogs(data || []);
    } catch (e: any) {
      toast.error("Falha ao carregar histórico: " + (e.message || ""));
      setBulkHistoryLogs([]);
    } finally {
      setBulkHistoryLoading(false);
    }
  };

  const handleResetSinglePassword = async (userId: string) => {
    const newPwd = prompt("Nova senha (mínimo 8 caracteres, maiúscula, número e especial):", generateTempPassword());
    if (!newPwd) return;
    if (!isPasswordValid(newPwd)) {
      toast.error("A senha deve ter no mínimo 8 caracteres, uma letra maiúscula, um número e um caractere especial.");
      return;
    }
    try {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { action: "reset-user-password", userId, newPassword: newPwd, forcePasswordChange: true },
      });
      if (error || !data?.success || Number(data?.updated || 0) === 0) {
        const rid = getBulkRequestId(data);
        throw new Error(`${getBulkFailureMessage(data, error?.message || "Erro ao redefinir senha.")}${rid ? ` Código de auditoria: ${rid}` : ""}`);
      }
      toast.success("Senha redefinida. O usuário deverá trocá-la no próximo login.");
      refetch();
    } catch (e: any) {
      toast.error(`${normalizePasswordResetMessage(e?.message)} Gere uma nova senha temporária e tente novamente.`);
    }
  };

  const handleConfirmSingleEmail = async (userId: string) => {
    try {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { action: "confirm-user-email", userId },
      });
      if (error || !data?.success) throw new Error(data?.error || error?.message || "Erro ao confirmar e-mail.");
      toast.success("E-mail confirmado com sucesso.");
      refetch();
    } catch (e: any) {
      toast.error(e.message);
    }
  };


  const { data: users, isLoading, refetch } = useQuery({
    queryKey: ["admin_users_full"],
    queryFn: async () => {
      const { data: profiles, error: profilesError } = await supabase
        .from("profiles")
        .select("*")
        .order("full_name");
      
      if (profilesError) throw profilesError;

      const { data: roles, error: rolesError } = await supabase
        .from("user_roles")
        .select("user_id, role");

      if (rolesError) throw rolesError;

      const rolesByUser = new Map<string, { role: string }[]>();
      (roles || []).forEach((r: any) => {
        const arr = rolesByUser.get(r.user_id) || [];
        arr.push({ role: r.role });
        rolesByUser.set(r.user_id, arr);
      });

      const profilesWithRoles = (profiles || []).map((p: any) => ({
        ...p,
        user_roles: rolesByUser.get(p.id) || [],
      }));

      const { data: participants, error: participantsError } = await supabase
        .from("participants")
        .select("*")
        .order("full_name");
      
      if (participantsError) throw participantsError;

      const profileEmails = new Set(profilesWithRoles.map(p => p.email?.toLowerCase()));
      
      const unexportedParticipants = (participants || [])
        .filter(p => p.email && !profileEmails.has(p.email.toLowerCase()))
        .map(p => ({
          id: `participant-${p.id}`,
          full_name: p.full_name,
          email: p.email,
          status: "not_exported",
          is_participant_only: true,
          real_participant_id: p.id,
          user_roles: [],
        }));

      return [...profilesWithRoles, ...unexportedParticipants];
    },
  });

  // Sincronização em tempo real: qualquer alteração em profiles/user_roles
  // recarrega a lista automaticamente sem o admin precisar atualizar a tela.
  useEffect(() => {
    const channel = supabase
      .channel("admin:users-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => refetch())
      .on("postgres_changes", { event: "*", schema: "public", table: "user_roles" }, () => refetch())
      .on("postgres_changes", { event: "*", schema: "public", table: "user_menu_permissions" }, () => refetch())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [refetch]);



  const { data: auditLogs, refetch: refetchAudit } = useQuery({
    queryKey: ["user_audit", selectedUser?.id],
    queryFn: async () => {
      if (!selectedUser) return [];
      const { data, error } = await supabase
        .from("user_audit_logs")
        .select("*")
        .eq("user_id", selectedUser.id)
        .order("created_at", { ascending: false });
      if (error) throw error;

      const adminIds = Array.from(
        new Set((data || []).map((l: any) => l.created_by).filter(Boolean))
      );
      let adminMap: Record<string, { full_name: string | null; email: string | null }> = {};
      if (adminIds.length > 0) {
        const { data: admins } = await supabase
          .from("profiles")
          .select("id, full_name, email")
          .in("id", adminIds);
        adminMap = Object.fromEntries(
          (admins || []).map((a: any) => [a.id, { full_name: a.full_name, email: a.email }])
        );
      }
      return (data || []).map((l: any) => ({
        ...l,
        admin_name: l.created_by ? (adminMap[l.created_by]?.full_name || adminMap[l.created_by]?.email || "Administrador") : "Sistema",
        admin_email: l.created_by ? adminMap[l.created_by]?.email : null,
      }));
    },
    enabled: !!selectedUser && isAuditOpen,
  });


  const handleUpdateStatus = async (userId: string, status: string) => {
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ status })
        .eq("id", userId);
      
      if (error) throw error;

      await supabase.from("user_audit_logs").insert({
        user_id: userId,
        action: "status_changed",
        description: `Status alterado para ${status}.`,
      });

      toast.success(`Status atualizado para ${status}`);
      refetch();
    } catch (error: any) {
      toast.error("Erro ao atualizar status: " + error.message);
    }
  };

  const handleUpdateRole = async (userId: string, role: string) => {
    try {
      const target = (users || []).find((u: any) => u.id === userId);
      const isLocked = (target?.email || "").toLowerCase() === LOCKED_ADMIN_EMAIL;
      if (isLocked && role !== "administrador") {
        toast.error(
          `O administrador raiz ${LOCKED_ADMIN_EMAIL} não pode ter o perfil rebaixado. A permissão permanece como administrador.`
        );
        refetch();
        return;
      }

      // Sempre força a alteração via edge function admin (service role),
      // evitando bloqueios de RLS no client. Funciona inclusive quando
      // o usuário-alvo não tem registro em user_roles ainda.
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { action: "bulk-update-roles", userIds: [userId], role },
      });
      if (error) throw error;
      if (data?.success === false) throw new Error(data?.error || "Falha ao atualizar papel.");
      const r = data?.results?.[0];
      if (r && r.ok === false) throw new Error(r.error || "Falha ao atualizar papel.");

      updateUsersCacheForRole([userId], role);
      toast.success("Papel atualizado com sucesso");
      refetch();
    } catch (error: any) {
      toast.error("Erro ao atualizar papel: " + (error?.message || "falha desconhecida"));
    }
  };



  const handleResendCode = async (email: string) => {
    try {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { action: "resend", email },
      });
      if (error || !data.success) throw new Error(data?.error || "Erro ao reenviar código.");
      toast.success("Código de confirmação reenviado.");
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleExportSingleParticipant = async (email: string) => {
    setIsExporting(true);
    try {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { action: "export-participants", email },
      });

      if (error || !data.success) throw new Error(data?.error || "Erro ao exportar participante.");
      const imported = Number(data.summary?.imported || 0);
      const skipped = Number(data.summary?.skipped || 0);
      const firstError = data.summary?.errors?.[0]?.error;
      if (imported === 0 && firstError) throw new Error(firstError);

      toast.success(imported > 0 ? "Participante exportado com sucesso." : `Nenhum participante exportado${skipped ? " — já existia como usuário." : "."}`);
      refetch();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportParticipants = async () => {
    setIsExporting(true);
    try {
      const { data, error } = await supabase.functions.invoke("auth-v2", {
        body: { action: "export-participants" },
      });

      if (error || !data.success) throw new Error(data?.error || "Erro ao exportar participantes.");

      toast.success(
        `Exportação concluída: ${data.summary.imported} novos usuários criados.`
      );
      refetch();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setIsExporting(false);
    }
  };

  const availableDomains = useMemo(() => {
    const set = new Set<string>();
    (users || []).forEach((u: any) => {
      const email = (u.email || "").toLowerCase();
      const at = email.indexOf("@");
      if (at >= 0) set.add(email.slice(at + 1));
    });
    return Array.from(set).sort();
  }, [users]);

  const filteredUsers = useMemo(() => {
    let result = users || [];

    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      result = result.filter(user => {
        const fullName = (user.full_name || "").toLowerCase();
        const email = (user.email || "").toLowerCase();
        return fullName.includes(search) || email.includes(search);
      });
    }

    if (filterStatus !== "all") {
      result = result.filter((u: any) => (u.status || "") === filterStatus);
    }

    if (filterDomain !== "all") {
      result = result.filter((u: any) => (u.email || "").toLowerCase().endsWith("@" + filterDomain));
    }

    if (filterConfirmed !== "all") {
      const want = filterConfirmed === "confirmed";
      result = result.filter((u: any) => !!u.email_confirmed === want);
    }

    if (emailSortOrder !== "none") {
      result = [...result].sort((a: any, b: any) => {
        const ea = (a.email || "").toLowerCase();
        const eb = (b.email || "").toLowerCase();
        if (ea < eb) return emailSortOrder === "az" ? -1 : 1;
        if (ea > eb) return emailSortOrder === "az" ? 1 : -1;
        return 0;
      });
    } else if (sortConfig) {
      result = [...result].sort((a, b) => {
        const valA = a[sortConfig.key] || "";
        const valB = b[sortConfig.key] || "";
        if (valA < valB) return sortConfig.direction === "asc" ? -1 : 1;
        if (valA > valB) return sortConfig.direction === "asc" ? 1 : -1;
        return 0;
      });
    }

    return result;
  }, [users, searchTerm, sortConfig, filterStatus, filterDomain, filterConfirmed, emailSortOrder]);


  const getStatusBadge = (status: string) => {
    switch (status) {
      case "active": return <Badge className="bg-green-500">Ativo</Badge>;
      case "pending": return <Badge variant="secondary">Pendente</Badge>;
      case "blocked": return <Badge variant="destructive">Bloqueado</Badge>;
      case "inactive": return <Badge variant="outline">Inativo</Badge>;
      case "not_exported": return <Badge variant="outline" className="text-muted-foreground italic">Não Exportado</Badge>;
      default: return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getForceChangeBadge = (forceChange: boolean) => {
    if (!forceChange) return null;
    return (
      <Badge variant="outline" className="text-red-600 border-red-200 bg-red-50 ml-2">
        Trocar Senha
      </Badge>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[300px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Buscar por nome ou e-mail..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          <RefreshCw className="mr-2 h-4 w-4" /> Atualizar
        </Button>
        <Button 
          variant="secondary" 
          size="sm" 
          onClick={handleExportParticipants}
          disabled={isExporting}
          className="bg-blue-600 hover:bg-blue-700 text-white"
        >
          {isExporting ? (
            <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Download className="mr-2 h-4 w-4" />
          )}
          Exportar Participantes para Usuários
        </Button>

        <Button 
          variant="default" 
          size="sm" 
          onClick={() => setIsCreateDialogOpen(true)}
          className="bg-green-600 hover:bg-green-700 text-white"
        >
          <UserPlus className="mr-2 h-4 w-4" /> Criar Usuário
        </Button>

        {selectedIds.size > 0 && (
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => { resetBulkProgress(); setBulkSelectedRole(""); setIsBulkRoleDialogOpen(true); }}
              className="border-primary text-primary"
              disabled={isBulkProcessing}
            >
              <ShieldCheck className="mr-2 h-4 w-4" /> Alterar Perfil em Massa ({selectedIds.size})
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => { resetBulkProgress(); setIsBulkResetPasswordOpen(true); }}
              className="border-amber-500 text-amber-700"
              disabled={isBulkProcessing}
            >
              <Lock className="mr-2 h-4 w-4" /> Resetar Senha em Massa ({selectedIds.size})
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => { resetBulkProgress(); setIsBulkConfirmEmailOpen(true); }}
              className="border-green-600 text-green-700"
              disabled={isBulkProcessing}
            >
              <CheckCircle className="mr-2 h-4 w-4" /> Confirmar E-mail em Massa ({selectedIds.size})
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                resetBulkProgress();
                setBulkEditForm({ job_title: "", phone: "", status: "active", applyJobTitle: false, applyPhone: false, applyStatus: false });
                setIsBulkEditOpen(true);
              }}
              className="border-blue-600 text-blue-700"
              disabled={isBulkProcessing}
            >
              <Edit2 className="mr-2 h-4 w-4" /> Editar em Massa ({selectedIds.size})
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => { setIsBulkHistoryOpen(true); loadBulkHistory(); }}
              className="border-slate-500 text-slate-700"
              disabled={isBulkProcessing}
            >
              <History className="mr-2 h-4 w-4" /> Ver Histórico ({selectedIds.size})
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => { resetBulkProgress(); setIsBulkBlockOpen(true); }}
              className="border-red-500 text-red-700"
              disabled={isBulkProcessing}
            >
              <Ban className="mr-2 h-4 w-4" /> Bloquear em Massa ({selectedIds.size})
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => { resetBulkProgress(); setIsBulkForcePwdOpen(true); }}
              className="border-purple-500 text-purple-700"
              disabled={isBulkProcessing}
            >
              <Lock className="mr-2 h-4 w-4" /> Forçar Troca de Senha ({selectedIds.size})
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => { resetBulkProgress(); setIsBulkInactivateOpen(true); }}
              className="border-gray-500 text-gray-700"
              disabled={isBulkProcessing}
            >
              <UserMinus className="mr-2 h-4 w-4" /> Inativar em Massa ({selectedIds.size})
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => { resetBulkProgress(); setIsBulkActivateOpen(true); }}
              className="border-emerald-600 text-emerald-700"
              disabled={isBulkProcessing}
            >
              <CheckCircle className="mr-2 h-4 w-4" /> Ativar em Massa ({selectedIds.size})
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => { resetBulkProgress(); setIsBulkDeactivateOpen(true); }}
              className="border-slate-500 text-slate-700"
              disabled={isBulkProcessing}
            >
              <UserMinus className="mr-2 h-4 w-4" /> Desativar em Massa ({selectedIds.size})
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => { resetBulkProgress(); setIsBulkDeleteOpen(true); }}
              className="border-red-600 text-red-700"
              disabled={isBulkProcessing}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Excluir em Massa ({selectedIds.size})
            </Button>
          </>
        )}
      </div>

      {/* Filtros: status, domínio, confirmação e ordenação por e-mail */}
      <div className="flex flex-wrap items-center gap-2">
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="h-9 w-[180px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os status</SelectItem>
            <SelectItem value="active">Ativo</SelectItem>
            <SelectItem value="pending">Pendente</SelectItem>
            <SelectItem value="blocked">Bloqueado</SelectItem>
            <SelectItem value="inactive">Inativo</SelectItem>
            <SelectItem value="not_exported">Não Exportado</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterConfirmed} onValueChange={setFilterConfirmed}>
          <SelectTrigger className="h-9 w-[200px]">
            <SelectValue placeholder="Tipo de e-mail" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os e-mails</SelectItem>
            <SelectItem value="confirmed">E-mail confirmado</SelectItem>
            <SelectItem value="unconfirmed">E-mail pendente</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterDomain} onValueChange={setFilterDomain}>
          <SelectTrigger className="h-9 w-[220px]">
            <SelectValue placeholder="Domínio" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os domínios</SelectItem>
            {availableDomains.map((d) => (
              <SelectItem key={d} value={d}>@{d}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={emailSortOrder} onValueChange={setEmailSortOrder}>
          <SelectTrigger className="h-9 w-[200px]">
            <SelectValue placeholder="Ordenar e-mails" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Sem ordenação</SelectItem>
            <SelectItem value="az">E-mail A → Z</SelectItem>
            <SelectItem value="za">E-mail Z → A</SelectItem>
          </SelectContent>
        </Select>
        {(filterStatus !== "all" || filterDomain !== "all" || filterConfirmed !== "all" || emailSortOrder !== "none") && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setFilterStatus("all");
              setFilterDomain("all");
              setFilterConfirmed("all");
              setEmailSortOrder("none");
            }}
          >
            Limpar filtros
          </Button>
        )}
        <span className="text-xs text-muted-foreground ml-auto">
          {filteredUsers?.length || 0} resultado(s)
        </span>
      </div>



      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead style={{ width: columnWidths.selection }}>
                <Checkbox 
                  checked={filteredUsers.length > 0 && selectedIds.size === filteredUsers.length}
                  onCheckedChange={handleSelectAll}
                />
              </TableHead>
              {[
                { key: "full_name", label: "Nome" },
                { key: "email", label: "E-mail" },
                { key: "role", label: "Perfil" },
                { key: "status", label: "Status" },
                { key: "email_confirmed", label: "E-mail Confirmado" },
                { key: "last_login_at", label: "Último Login" },
              ].map((col) => (
                <TableHead 
                  key={col.key} 
                  style={{ width: columnWidths[col.key], position: "relative" }}
                  className="group"
                >
                  <div 
                    className="flex items-center gap-1 cursor-pointer select-none"
                    onClick={() => handleSort(col.key)}
                  >
                    {col.label}
                    <ArrowUpDown className="h-3 w-3 opacity-50" />
                  </div>
                  <div 
                    className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary/50 transition-colors"
                    onMouseDown={(e) => startResizing(col.key, e)}
                  />
                </TableHead>
              ))}
              <TableHead className="text-right" style={{ width: columnWidths.actions }}>Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={8} className="text-center py-8">Carregando...</TableCell></TableRow>
            ) : filteredUsers?.length === 0 ? (
              <TableRow><TableCell colSpan={8} className="text-center py-8">Nenhum usuário encontrado.</TableCell></TableRow>
            ) : filteredUsers?.map((user: any) => (
              <TableRow key={user.id} className={selectedIds.has(user.id) ? "bg-muted/50" : ""}>
                <TableCell>
                  <Checkbox 
                    checked={selectedIds.has(user.id)}
                    onCheckedChange={(checked) => handleSelectOne(user.id, checked as boolean)}
                  />
                </TableCell>
                <TableCell className="font-medium whitespace-nowrap">
                  {user.full_name}
                  {getForceChangeBadge(user.force_password_change)}
                </TableCell>
                <TableCell className="whitespace-nowrap">{user.email}</TableCell>
                <TableCell>
                  {!user.is_participant_only ? (
                    <Select 
                      value={user.user_roles?.[0]?.role || "solicitante"}
                      onValueChange={(val) => handleUpdateRole(user.id, val)}
                    >
                      <SelectTrigger className="h-8 w-full capitalize">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="solicitante">Solicitante</SelectItem>
                        <SelectItem value="tecnico">Técnico</SelectItem>
                        <SelectItem value="coordenador">Coordenador</SelectItem>
                        <SelectItem value="administrador">Administrador</SelectItem>
                      </SelectContent>
                    </Select>
                  ) : (
                    <span className="text-xs text-muted-foreground italic">N/A</span>
                  )}
                </TableCell>
                <TableCell>{getStatusBadge(user.status)}</TableCell>
                <TableCell>
                  {user.email_confirmed ? (
                    <Badge variant="outline" className="text-green-600 border-green-200 bg-green-50">Confirmado</Badge>
                  ) : (
                    <Badge variant="outline" className="text-amber-600 border-amber-200 bg-amber-50 text-[10px]">Pendente</Badge>
                  )}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                  {user.last_login_at ? format(new Date(user.last_login_at), "dd/MM/yy HH:mm") : "-"}
                </TableCell>
                <TableCell className="text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuLabel>Ações</DropdownMenuLabel>
                      
                      {user.is_participant_only ? (
                        <DropdownMenuItem onClick={() => handleExportSingleParticipant(user.email)}>
                          <Download className="mr-2 h-4 w-4" /> Exportar para Usuários
                        </DropdownMenuItem>
                      ) : (
                        <>
                          <DropdownMenuItem onClick={() => { setSelectedUser(user); setIsDetailsOpen(true); }}>
                            <UserCog className="mr-2 h-4 w-4" /> Detalhes / Editar
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => { setSelectedUser(user); setIsAuditOpen(true); }}>
                            <History className="mr-2 h-4 w-4" /> Ver Histórico
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {!user.email_confirmed && user.email && (
                            <>
                              <DropdownMenuItem onClick={() => handleResendCode(user.email)}>
                                <Mail className="mr-2 h-4 w-4" /> Reenviar Código
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleConfirmSingleEmail(user.id)}>
                                <CheckCircle className="mr-2 h-4 w-4 text-green-600" /> Confirmar E-mail Manualmente
                              </DropdownMenuItem>
                            </>
                          )}
                          <DropdownMenuItem onClick={() => {
                            setSelectedUser(user);
                            setNewPasswordManual(generateTempPassword());
                            setForceChangeManual(true);
                            setIsResettingPassword(true);
                            setIsDetailsOpen(true);
                          }}>
                            <RefreshCw className="mr-2 h-4 w-4" /> Resetar Senha
                          </DropdownMenuItem>
                          {user.status !== "active" && (
                            <DropdownMenuItem onClick={() => handleUpdateStatus(user.id, "active")}>
                              <CheckCircle className="mr-2 h-4 w-4" /> Ativar Usuário
                            </DropdownMenuItem>
                          )}
                          {user.status !== "blocked" && (
                            <DropdownMenuItem className="text-destructive" onClick={() => handleUpdateStatus(user.id, "blocked")}>
                              <Ban className="mr-2 h-4 w-4" /> Bloquear Usuário
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem onClick={async () => {
                            try {
                              const { error } = await supabase.from("profiles").update({ force_password_change: true }).eq("id", user.id);
                              if (error) throw error;
                              toast.success("Usuário forçado a trocar senha no próximo login.");
                              refetch();
                            } catch (err: any) {
                              toast.error(err.message);
                            }
                          }}>
                            <Lock className="mr-2 h-4 w-4" /> Forçar Troca de Senha
                          </DropdownMenuItem>
                          {user.status !== "inactive" && (
                            <DropdownMenuItem onClick={() => handleUpdateStatus(user.id, "inactive")}>
                              <UserMinus className="mr-2 h-4 w-4" /> Inativar Usuário
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteUser(user.id)}>
                            <Trash2 className="mr-2 h-4 w-4" /> Deletar Usuário
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* User Details / Edit Dialog */}
      <Dialog
        open={isDetailsOpen}
        onOpenChange={(o) => {
          if (!o) {
            setIsEditing(false);
            setIsResettingPassword(false);
          }
          setIsDetailsOpen(o);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {isEditing ? "Editar Usuário" : isResettingPassword ? "Redefinir Senha" : "Detalhes do Usuário"}
            </DialogTitle>
            <DialogDescription>
              {isEditing
                ? `Atualize os dados pessoais e o perfil de ${selectedUser?.full_name || selectedUser?.email}.`
                : isResettingPassword
                  ? `Defina uma nova senha para ${selectedUser?.full_name || selectedUser?.email}.`
                  : `Visualize as informações de ${selectedUser?.full_name || selectedUser?.email}.`}
            </DialogDescription>
          </DialogHeader>

          {isResettingPassword ? (
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="manual-new-password">Nova senha temporária</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setNewPasswordManual(generateTempPassword())}
                  >
                    <RefreshCw className="mr-2 h-4 w-4" /> Gerar nova senha
                  </Button>
                </div>
                <Input
                  id="manual-new-password"
                  type="text"
                  value={newPasswordManual}
                  onChange={(e) => setNewPasswordManual(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                />
                <PasswordRequirements password={newPasswordManual} showMatch={false} />
                <p className="text-xs text-muted-foreground">
                  Se a senha for recusada, ela foi bloqueada por segurança por ser comum, previsível ou exposta em vazamentos. Gere uma nova senha e tente novamente.
                </p>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="manual-force-change"
                  checked={forceChangeManual}
                  onCheckedChange={(checked) => setForceChangeManual(checked as boolean)}
                />
                <Label htmlFor="manual-force-change" className="cursor-pointer">
                  Exigir que o usuário altere a senha no próximo login
                </Label>
              </div>
            </div>
          ) : !isEditing ? (
            <div className="grid grid-cols-2 gap-4 py-4">
              <div className="space-y-1">
                <span className="text-xs font-semibold text-muted-foreground uppercase">Nome Completo</span>
                <p className="text-sm">{selectedUser?.full_name}</p>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-semibold text-muted-foreground uppercase">E-mail</span>
                <p className="text-sm">{selectedUser?.email}</p>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-semibold text-muted-foreground uppercase">Telefone</span>
                <p className="text-sm">{selectedUser?.phone || "Não informado"}</p>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-semibold text-muted-foreground uppercase">Cargo</span>
                <p className="text-sm">{selectedUser?.job_title || "Não informado"}</p>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-semibold text-muted-foreground uppercase">Status</span>
                <div>{getStatusBadge(selectedUser?.status)}</div>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-semibold text-muted-foreground uppercase">Perfil</span>
                <p className="text-sm capitalize">{selectedUser?.user_roles?.[0]?.role || "solicitante"}</p>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-semibold text-muted-foreground uppercase">Cadastro em</span>
                <p className="text-sm">{selectedUser?.created_at ? format(new Date(selectedUser.created_at), "dd/MM/yyyy HH:mm") : "-"}</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 py-4">
              <div className="space-y-2 col-span-2">
                <Label>Nome Completo</Label>
                <Input
                  value={editForm.full_name}
                  onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                />
              </div>
              <div className="space-y-2 col-span-2">
                <Label>E-mail</Label>
                <Input
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  disabled={(selectedUser?.email || "").toLowerCase() === LOCKED_ADMIN_EMAIL}
                  placeholder="usuario@dominio.com"
                />
                <p className="text-[11px] text-muted-foreground">
                  {(selectedUser?.email || "").toLowerCase() === LOCKED_ADMIN_EMAIL
                    ? "O e-mail do administrador raiz do sistema não pode ser alterado."
                    : "Alterar o e-mail atualizará o login do usuário e confirmará automaticamente o novo endereço."}
                </p>
              </div>
              <div className="space-y-2">
                <Label>Telefone</Label>
                <Input
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  placeholder="(00) 00000-0000"
                />
              </div>
              <div className="space-y-2">
                <Label>Cargo</Label>
                <Input
                  value={editForm.job_title}
                  onChange={(e) => setEditForm({ ...editForm, job_title: e.target.value })}
                  placeholder="Ex.: Analista de TI"
                />
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={editForm.status} onValueChange={(v) => setEditForm({ ...editForm, status: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Ativo</SelectItem>
                    <SelectItem value="pending">Pendente</SelectItem>
                    <SelectItem value="blocked">Bloqueado</SelectItem>
                    <SelectItem value="inactive">Inativo</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Perfil</Label>
                <Select
                  value={editForm.role}
                  onValueChange={(v) => setEditForm({ ...editForm, role: v })}
                  disabled={(selectedUser?.email || "").toLowerCase() === LOCKED_ADMIN_EMAIL}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="solicitante">Solicitante</SelectItem>
                    <SelectItem value="tecnico">Técnico</SelectItem>
                    <SelectItem value="coordenador">Coordenador</SelectItem>
                    <SelectItem value="administrador">Administrador</SelectItem>
                  </SelectContent>
                </Select>
                {(selectedUser?.email || "").toLowerCase() === LOCKED_ADMIN_EMAIL && (
                  <p className="text-[11px] text-amber-700">
                    Este é o administrador raiz do sistema e o perfil não pode ser alterado.
                  </p>
                )}
              </div>
            </div>
          )}

          <DialogFooter>
            {isResettingPassword ? (
              <>
                <Button variant="outline" onClick={() => { setIsResettingPassword(false); setIsDetailsOpen(false); }}>
                  Cancelar
                </Button>
                <Button 
                  onClick={async () => {
                    if (!isPasswordValid(newPasswordManual)) {
                      toast.error("A senha deve ter no mínimo 8 caracteres, uma letra maiúscula, um número e um caractere especial.");
                      return;
                    }
                    const { data: { user: adminUser } } = await supabase.auth.getUser();
                    const adminId = adminUser?.id ?? null;
                    const targetId = selectedUser.id;
                    const targetLabel = selectedUser.full_name || selectedUser.email || targetId;
                    let success = false;
                    let errorMessage: string | null = null;

                    try {
                      const { data, error } = await supabase.functions.invoke("auth-v2", {
                        body: { 
                          action: "reset-user-password", 
                          userId: targetId, 
                          newPassword: newPasswordManual, 
                          forcePasswordChange: forceChangeManual 
                        },
                      });
                      if (error || !data?.success || Number(data?.updated || 0) === 0) {
                        const rid = getBulkRequestId(data);
                        throw new Error(`${getBulkFailureMessage(data, error?.message || "Erro ao redefinir senha.")}${rid ? ` Código de auditoria: ${rid}` : ""}`);
                      }

                      success = true;

                      toast.success(
                        forceChangeManual
                          ? `Senha redefinida para ${targetLabel}. A tarja "Trocar Senha" foi mantida — o usuário precisará trocar a senha no próximo login.`
                          : `Senha redefinida para ${targetLabel}. A tarja "Trocar Senha" foi removida e a troca obrigatória no próximo login foi desativada.`,
                        { duration: 6000 }
                      );
                      setIsResettingPassword(false);
                      setIsDetailsOpen(false);
                      await refetch();
                      await queryClient.invalidateQueries({ queryKey: ["user_audit", targetId] });
                    } catch (e: any) {
                      errorMessage = normalizePasswordResetMessage(e?.message, "Erro desconhecido ao redefinir senha.");
                      const code = e?.code || "";
                      const msg = (errorMessage || "").toLowerCase();
                      const isRls =
                        code === "42501" ||
                        msg.includes("row-level security") ||
                        msg.includes("permission denied") ||
                        msg.includes("not authorized") ||
                        msg.includes("não autorizado");
                      const stage = `redefinir a senha de ${targetLabel}`;
                      if (isRls) {
                        toast.error(
                          `Permissão negada (RLS) ao ${stage}. Verifique se seu perfil possui privilégios de administrador.`,
                          { duration: 8000 }
                        );
                      } else {
                        toast.error(`Falha ao ${stage}: ${errorMessage} Gere uma nova senha temporária e tente novamente.`, { duration: 9000 });
                      }
                    } finally {
                      // Auditoria: registra a redefinição de senha e o estado da exigência de troca.
                      try {
                        await supabase.from("user_audit_logs").insert([
                          {
                            user_id: targetId,
                            created_by: adminId,
                            action: success ? "admin_password_reset_success" : "admin_password_reset_failed",
                            description: success
                              ? `Administrador redefiniu a senha de ${targetLabel}.`
                              : `Falha ao redefinir a senha de ${targetLabel}: ${errorMessage}`,
                          },
                          {
                            user_id: targetId,
                            created_by: adminId,
                            action: forceChangeManual
                              ? "force_password_change_enabled"
                              : "force_password_change_disabled",
                            description: forceChangeManual
                              ? `Exigência de troca de senha no próximo login ATIVADA para ${targetLabel}.`
                              : `Exigência de troca de senha no próximo login DESATIVADA para ${targetLabel} (tarja removida).`,
                          },
                        ]);
                      } catch {
                        // Auditoria nunca deve bloquear o fluxo principal.
                      }
                      await refetch();
                      await queryClient.invalidateQueries({ queryKey: ["user_audit", targetId] });
                    }

                  }}
                >
                  Confirmar Redefinição
                </Button>



              </>
            ) : !isEditing ? (
              <>
                <Button variant="outline" onClick={() => setIsDetailsOpen(false)}>Fechar</Button>
                <Button
                  onClick={() => {
                    if (!selectedUser) return;
                    setEditForm({
                      full_name: selectedUser.full_name || "",
                      email: selectedUser.email || "",
                      phone: selectedUser.phone || "",
                      job_title: selectedUser.job_title || "",
                      status: selectedUser.status || "active",
                      role: selectedUser.user_roles?.[0]?.role || "solicitante",
                    });
                    setIsEditing(true);
                  }}
                >
                  <Edit2 className="mr-2 h-4 w-4" /> Editar Dados
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" onClick={() => setIsEditing(false)} disabled={isSavingEdit}>
                  Cancelar
                </Button>
                <Button
                  disabled={isSavingEdit || !editForm.full_name.trim()}
                  onClick={async () => {
                    if (!selectedUser) return;
                    const isLocked = (selectedUser.email || "").toLowerCase() === LOCKED_ADMIN_EMAIL;
                    const currentRole = selectedUser.user_roles?.[0]?.role || "solicitante";
                    if (isLocked && editForm.role !== "administrador") {
                      toast.error(
                        `O administrador raiz ${LOCKED_ADMIN_EMAIL} não pode ter o perfil rebaixado.`
                      );
                      return;
                    }
                    setIsSavingEdit(true);
                    try {
                      const newEmail = (editForm.email || "").trim().toLowerCase();
                      const oldEmail = (selectedUser.email || "").trim().toLowerCase();
                      if (newEmail && newEmail !== oldEmail) {
                        if (isLocked) throw new Error(`O e-mail do administrador raiz ${LOCKED_ADMIN_EMAIL} não pode ser alterado.`);
                        const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                        if (!emailRe.test(newEmail)) throw new Error("E-mail inválido.");
                        // Pré-validação de duplicidade na lista carregada
                        const dup = (users || []).find(
                          (u: any) => u.id !== selectedUser.id && (u.email || "").toLowerCase() === newEmail
                        );
                        if (dup) {
                          throw new Error(
                            `O e-mail "${newEmail}" já está em uso por ${dup.full_name || dup.email}. Escolha outro endereço.`
                          );
                        }
                        const invokeChangeEmail = async () =>
                          supabase.functions.invoke("auth-v2", {
                            body: { action: "change-user-email", userId: selectedUser.id, newEmail },
                          });
                        let { data: eData, error: eErr } = await invokeChangeEmail();
                        // Auto-retry quando a edge function ainda está com a versão antiga em cache ("Ação inválida").
                        const isInvalidAction = () =>
                          /ação inválida/i.test(String(eData?.error || eErr?.message || ""));
                        if (isInvalidAction()) {
                          toast.message("Atualizando o servidor… tentando novamente automaticamente.");
                          await new Promise((r) => setTimeout(r, 1500));
                          ({ data: eData, error: eErr } = await invokeChangeEmail());
                          if (isInvalidAction()) {
                            throw new Error(
                              "A alteração de e-mail já foi liberada, mas seu navegador ainda está usando uma versão antiga. Recarregue a página e tente novamente."
                            );
                          }
                        }
                        if (eErr) throw eErr;
                        if (!eData?.success) {
                          if (eData?.code === "email_already_registered") {
                            throw new Error(`O e-mail "${newEmail}" já está cadastrado para outro usuário.`);
                          }
                          throw new Error(eData?.error || "Falha ao alterar o e-mail.");
                        }
                      }

                      const { error: profErr } = await supabase
                        .from("profiles")
                        .update({
                          full_name: editForm.full_name.trim(),
                          phone: editForm.phone.trim() || null,
                          job_title: editForm.job_title.trim() || null,
                          status: editForm.status,
                        })
                        .eq("id", selectedUser.id);
                      if (profErr) throw profErr;

                      const effectiveRole = isLocked ? "administrador" : editForm.role;
                      if (effectiveRole !== currentRole) {
                        const { data: rData, error: rErr } = await supabase.functions.invoke("auth-v2", {
                          body: { action: "bulk-update-roles", userIds: [selectedUser.id], role: effectiveRole },
                        });
                        if (rErr) throw rErr;
                        if (rData?.success === false) throw new Error(rData?.error || "Falha ao atualizar papel.");
                        const rr = rData?.results?.[0];
                        if (rr && rr.ok === false) throw new Error(rr.error || "Falha ao atualizar papel.");
                      }

                      await supabase.from("user_audit_logs").insert({
                        user_id: selectedUser.id,
                        action: "profile_updated",
                        description: `Dados pessoais atualizados pelo administrador.`,
                      });

                      toast.success("Dados do usuário atualizados com sucesso.");
                      setIsEditing(false);
                      setIsDetailsOpen(false);
                      refetch();
                    } catch (err: any) {
                      const message = String(err?.message || "falha desconhecida");
                      toast.error(
                        /ação inválida/i.test(message)
                          ? "Não foi possível confirmar a alteração de e-mail porque o servidor ainda está atualizando. Recarregue a página e tente novamente."
                          : "Erro ao salvar: " + message
                      );
                    } finally {
                      setIsSavingEdit(false);
                    }
                  }}
                >
                  {isSavingEdit ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                  Salvar Alterações
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* Audit Logs Dialog */}
      <Dialog open={isAuditOpen} onOpenChange={setIsAuditOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Histórico de Auditoria</DialogTitle>
            <DialogDescription>
              Ações realizadas para o usuário {selectedUser?.full_name || selectedUser?.email}.
            </DialogDescription>
          </DialogHeader>

          {(() => {
            const PASSWORD_ACTIONS = new Set([
              "admin_password_reset_success",
              "admin_password_reset_failed",
              "force_password_change_enabled",
              "force_password_change_disabled",
              "force_password_change",
              "password_changed",
            ]);
            const visibleLogs = (auditLogs || []).filter((l: any) =>
              auditFilterPasswordOnly ? PASSWORD_ACTIONS.has(l.action) : true
            );
            const isSuccess = (a: string) =>
              !a.includes("failed") && !a.includes("error");
            const actionLabel = (a: string) => {
              const map: Record<string, string> = {
                admin_password_reset_success: "Redefinição de senha (sucesso)",
                admin_password_reset_failed: "Redefinição de senha (falha)",
                force_password_change_enabled: "Exigir troca no próximo login: ATIVADO",
                force_password_change_disabled: "Exigir troca no próximo login: DESATIVADO",
                force_password_change: "Exigir troca de senha",
                password_changed: "Senha alterada pelo usuário",
                status_changed: "Status alterado",
              };
              return map[a] || a.replace(/_/g, " ");
            };

            const exportRows = visibleLogs.map((l: any) => ({
              data: format(new Date(l.created_at), "dd/MM/yyyy HH:mm:ss"),
              acao: actionLabel(l.action),
              resultado: isSuccess(l.action) ? "Sucesso" : "Falha",
              usuario: selectedUser?.full_name || selectedUser?.email || selectedUser?.id || "",
              admin: l.admin_name || "Sistema",
              admin_email: l.admin_email || "",
              descricao: l.description || "",
            }));

            const handleExportCSV = () => {
              if (exportRows.length === 0) {
                toast.info("Nenhum registro para exportar.");
                return;
              }
              const headers = ["Data/Hora", "Ação", "Resultado", "Usuário", "Administrador", "E-mail do Admin", "Descrição"];
              const csv = [
                headers.map((h) => escapeCsvCell(h)).join(";"),
                ...exportRows.map(r => [r.data, r.acao, r.resultado, r.usuario, r.admin, r.admin_email, r.descricao].map(escapeCsvCell).join(";")),
              ].join("\n");
              const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `auditoria-senha-${selectedUser?.email || selectedUser?.id}-${format(new Date(), "yyyyMMdd-HHmm")}.csv`;
              a.click();
              URL.revokeObjectURL(url);
              toast.success(`${exportRows.length} registro(s) exportado(s) em CSV.`);
            };

            const handleExportPDF = () => {
              if (exportRows.length === 0) {
                toast.info("Nenhum registro para exportar.");
                return;
              }
              const doc = new jsPDF({ orientation: "landscape" });
              doc.setFontSize(14);
              doc.text("Auditoria - Redefinição de Senha e Exigência de Troca", 14, 14);
              doc.setFontSize(10);
              doc.text(
                `Usuário: ${selectedUser?.full_name || ""} <${selectedUser?.email || ""}>`,
                14,
                21
              );
              doc.text(`Gerado em: ${format(new Date(), "dd/MM/yyyy HH:mm:ss")}`, 14, 27);
              autoTable(doc, {
                startY: 32,
                head: [["Data/Hora", "Ação", "Resultado", "Administrador", "Descrição"]],
                body: exportRows.map(r => [r.data, r.acao, r.resultado, r.admin, r.descricao]),
                styles: { fontSize: 8, cellPadding: 2 },
                headStyles: { fillColor: [30, 64, 175] },
              });
              doc.save(`auditoria-senha-${selectedUser?.email || selectedUser?.id}-${format(new Date(), "yyyyMMdd-HHmm")}.pdf`);
              toast.success(`${exportRows.length} registro(s) exportado(s) em PDF.`);
            };

            return (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="audit-filter-pwd"
                      checked={auditFilterPasswordOnly}
                      onCheckedChange={(c) => setAuditFilterPasswordOnly(!!c)}
                    />
                    <Label htmlFor="audit-filter-pwd" className="flex items-center gap-1 text-sm font-normal cursor-pointer">
                      <Filter className="h-3.5 w-3.5" />
                      Somente eventos de senha / exigir troca
                    </Label>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={handleExportCSV} disabled={exportRows.length === 0}>
                      <FileDown className="mr-2 h-4 w-4" /> CSV
                    </Button>
                    <Button size="sm" variant="outline" onClick={handleExportPDF} disabled={exportRows.length === 0}>
                      <FileText className="mr-2 h-4 w-4" /> PDF
                    </Button>
                  </div>
                </div>

                <div className="space-y-2 py-3">
                  {visibleLogs.length === 0 ? (
                    <p className="text-center text-muted-foreground py-6 text-sm">
                      Nenhuma ação registrada {auditFilterPasswordOnly ? "para senha/exigir troca" : ""}.
                    </p>
                  ) : (
                    visibleLogs.map((log: any) => {
                      const ok = isSuccess(log.action);
                      return (
                        <button
                          key={log.id}
                          type="button"
                          onClick={() => setAuditDetail(log)}
                          className="w-full text-left flex gap-3 p-3 rounded-lg border bg-muted/30 hover:bg-muted/60 transition"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap justify-between items-center gap-2 mb-1">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-sm">{actionLabel(log.action)}</span>
                                <Badge variant={ok ? "default" : "destructive"} className="text-[10px]">
                                  {ok ? "Sucesso" : "Falha"}
                                </Badge>
                              </div>
                              <span className="text-[10px] text-muted-foreground">
                                {format(new Date(log.created_at), "dd/MM/yyyy HH:mm:ss")}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground truncate">{log.description}</p>
                            <p className="text-[10px] text-muted-foreground mt-1">
                              Por: <span className="font-medium">{log.admin_name}</span>
                            </p>
                          </div>
                          <Eye className="h-4 w-4 text-muted-foreground self-center" />
                        </button>
                      );
                    })
                  )}
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Audit Event Details Dialog */}
      <Dialog open={!!auditDetail} onOpenChange={(o) => !o && setAuditDetail(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Detalhes do Evento de Auditoria</DialogTitle>
            <DialogDescription>Informações completas do registro selecionado.</DialogDescription>
          </DialogHeader>
          {auditDetail && (() => {
            const ok = !auditDetail.action.includes("failed") && !auditDetail.action.includes("error");
            return (
              <div className="space-y-3 text-sm">
                <div className="grid grid-cols-3 gap-2">
                  <span className="text-muted-foreground">Ação</span>
                  <span className="col-span-2 font-medium">{auditDetail.action.replace(/_/g, " ")}</span>

                  <span className="text-muted-foreground">Resultado</span>
                  <span className="col-span-2">
                    <Badge variant={ok ? "default" : "destructive"}>{ok ? "Sucesso" : "Falha"}</Badge>
                  </span>

                  <span className="text-muted-foreground">Data/Hora</span>
                  <span className="col-span-2 font-mono text-xs">
                    {format(new Date(auditDetail.created_at), "dd/MM/yyyy HH:mm:ss")}
                  </span>

                  <span className="text-muted-foreground">Usuário</span>
                  <span className="col-span-2">
                    {selectedUser?.full_name || "—"}<br />
                    <span className="text-xs text-muted-foreground">{selectedUser?.email}</span>
                  </span>

                  <span className="text-muted-foreground">Administrador</span>
                  <span className="col-span-2">
                    {auditDetail.admin_name}<br />
                    {auditDetail.admin_email && (
                      <span className="text-xs text-muted-foreground">{auditDetail.admin_email}</span>
                    )}
                  </span>

                  <span className="text-muted-foreground">ID do evento</span>
                  <span className="col-span-2 font-mono text-[10px] break-all">{auditDetail.id}</span>
                </div>

                <div className="border-t pt-3">
                  <span className="text-muted-foreground text-xs">Descrição completa</span>
                  <p className="mt-1 whitespace-pre-wrap text-sm">{auditDetail.description || "—"}</p>
                </div>
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAuditDetail(null)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* Create User Dialog */}
      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Criar Novo Usuário</DialogTitle>
            <DialogDescription>Informe os dados para cadastrar um novo usuário no sistema.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="fullName">Nome Completo</Label>
              <Input 
                id="fullName" 
                value={newUser.full_name} 
                onChange={(e) => setNewUser({...newUser, full_name: e.target.value})} 
                placeholder="Ex: João Silva"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <Input 
                id="email" 
                type="email" 
                value={newUser.email} 
                onChange={(e) => setNewUser({...newUser, email: e.target.value})} 
                placeholder="joao@facom.com.br"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="role">Perfil</Label>
              <Select value={newUser.role} onValueChange={(val) => setNewUser({...newUser, role: val})}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="solicitante">Solicitante</SelectItem>
                  <SelectItem value="tecnico">Técnico</SelectItem>
                  <SelectItem value="coordenador">Coordenador</SelectItem>
                  <SelectItem value="administrador">Administrador</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="bg-amber-50 p-3 rounded text-amber-800 text-xs flex gap-2">
              <Lock className="h-4 w-4 shrink-0" />
              <p>Uma <strong>senha temporária aleatória</strong> será gerada e o usuário será obrigado a trocá-la no primeiro acesso.</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreateDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleCreateUser} disabled={!newUser.full_name || !newUser.email}>Criar Usuário</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk progress + done helper */}
      {(() => null)()}

      {/* Bulk Role Dialog */}
      <Dialog open={isBulkRoleDialogOpen} onOpenChange={(o) => { if (!isBulkProcessing) setIsBulkRoleDialogOpen(o); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Alterar Permissão em Massa</DialogTitle>
            <DialogDescription>
              Selecione o novo perfil para os {selectedIds.size} usuário(s) selecionado(s).
              O administrador raiz <strong>{LOCKED_ADMIN_EMAIL}</strong> nunca é rebaixado.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <Select value={bulkSelectedRole} onValueChange={setBulkSelectedRole} disabled={isBulkProcessing || bulkProgress.done}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione o novo perfil..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="solicitante">Solicitante</SelectItem>
                <SelectItem value="tecnico">Técnico</SelectItem>
                <SelectItem value="coordenador">Coordenador</SelectItem>
                <SelectItem value="administrador">Administrador</SelectItem>
              </SelectContent>
            </Select>
            <BulkProgressBlock progress={bulkProgress} />
            <BulkResultDetails results={bulkResultDetails} />
          </div>
          <DialogFooter>
            {!bulkProgress.done ? (
              <>
                <Button variant="outline" onClick={() => setIsBulkRoleDialogOpen(false)} disabled={isBulkProcessing}>
                  Cancelar
                </Button>
                <Button onClick={handleBulkUpdateRole} disabled={isBulkProcessing || !bulkSelectedRole}>
                  {isBulkProcessing ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                  OK — Aplicar
                </Button>
              </>
            ) : (
              <Button onClick={() => { setIsBulkRoleDialogOpen(false); setSelectedIds(new Set()); resetBulkProgress(); }}>
                <ThumbsUp className="mr-2 h-4 w-4" /> Concluído
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Reset Password Dialog */}
      <Dialog open={isBulkResetPasswordOpen} onOpenChange={(o) => { if (!isBulkProcessing) setIsBulkResetPasswordOpen(o); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Resetar Senha em Massa</DialogTitle>
            <DialogDescription>
              Defina a nova senha para os {selectedIds.size} usuário(s) selecionado(s).
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="bulkPwd">Nova senha temporária</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setBulkResetPassword(generateTempPassword())}
                  disabled={isBulkProcessing || bulkProgress.done}
                >
                  <RefreshCw className="mr-2 h-4 w-4" /> Gerar nova senha
                </Button>
              </div>
              <Input
                id="bulkPwd"
                type="text"
                value={bulkResetPassword}
                onChange={(e) => setBulkResetPassword(e.target.value)}
                  placeholder="Mínimo de 8 caracteres"
                disabled={isBulkProcessing || bulkProgress.done}
              />
                <PasswordRequirements password={bulkResetPassword} showMatch={false} />
              <p className="text-xs text-muted-foreground">
                  Se o sistema recusar a senha, ela é comum, previsível ou já apareceu em vazamentos públicos. Clique em “Gerar nova senha” e tente novamente.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="forceChange"
                checked={bulkResetForceChange}
                onCheckedChange={(c) => setBulkResetForceChange(Boolean(c))}
                disabled={isBulkProcessing || bulkProgress.done}
              />
              <Label htmlFor="forceChange" className="text-sm cursor-pointer">
                Forçar troca de senha no próximo login
              </Label>
            </div>
            <div className="bg-amber-50 p-3 rounded text-amber-800 text-xs flex gap-2">
              <Lock className="h-4 w-4 shrink-0" />
              <p>
                Esta ação substitui imediatamente a senha dos usuários selecionados e registra na auditoria. Caso apareça falha de senha fraca, significa que a senha foi bloqueada por segurança; gere uma nova senha temporária e aplique novamente.
              </p>
            </div>
            <BulkProgressBlock progress={bulkProgress} />
            <BulkResultDetails results={bulkResultDetails} />
          </div>
          <DialogFooter>
            {!bulkProgress.done ? (
              <>
                <Button variant="outline" onClick={() => setIsBulkResetPasswordOpen(false)} disabled={isBulkProcessing}>
                  Cancelar
                </Button>
                <Button onClick={handleBulkResetPassword} disabled={isBulkProcessing || !isPasswordValid(bulkResetPassword)}>
                  {isBulkProcessing ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                  OK — Aplicar
                </Button>
              </>
            ) : (
              <Button onClick={() => { setIsBulkResetPasswordOpen(false); setSelectedIds(new Set()); resetBulkProgress(); }}>
                <ThumbsUp className="mr-2 h-4 w-4" /> Concluído
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Confirm Email Dialog */}
      <Dialog open={isBulkConfirmEmailOpen} onOpenChange={(o) => { if (!isBulkProcessing) setIsBulkConfirmEmailOpen(o); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar E-mail em Massa</DialogTitle>
            <DialogDescription>
              Confirmar manualmente o e-mail de {selectedIds.size} usuário(s) selecionado(s)?
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="bg-green-50 p-3 rounded text-green-800 text-xs flex gap-2">
              <CheckCircle className="h-4 w-4 shrink-0" />
              <p>Os usuários poderão fazer login imediatamente após a confirmação.</p>
            </div>
            <BulkProgressBlock progress={bulkProgress} />
          </div>
          <DialogFooter>
            {!bulkProgress.done ? (
              <>
                <Button variant="outline" onClick={() => setIsBulkConfirmEmailOpen(false)} disabled={isBulkProcessing}>
                  Cancelar
                </Button>
                <Button onClick={handleBulkConfirmEmail} disabled={isBulkProcessing}>
                  {isBulkProcessing ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                  OK — Aplicar
                </Button>
              </>
            ) : (
              <Button onClick={() => { setIsBulkConfirmEmailOpen(false); setSelectedIds(new Set()); resetBulkProgress(); }}>
                <ThumbsUp className="mr-2 h-4 w-4" /> Concluído
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Edit Dialog */}
      <Dialog open={isBulkEditOpen} onOpenChange={(o) => { if (!isBulkProcessing) setIsBulkEditOpen(o); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Usuários em Massa</DialogTitle>
            <DialogDescription>
              Marque os campos que deseja aplicar para os {selectedIds.size} usuário(s) selecionado(s).
              Apenas os campos marcados serão atualizados.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="space-y-2 border rounded p-3">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="applyJob"
                  checked={bulkEditForm.applyJobTitle}
                  onCheckedChange={(c) => setBulkEditForm({ ...bulkEditForm, applyJobTitle: Boolean(c) })}
                  disabled={isBulkProcessing || bulkProgress.done}
                />
                <Label htmlFor="applyJob" className="cursor-pointer">Cargo</Label>
              </div>
              <Input
                value={bulkEditForm.job_title}
                onChange={(e) => setBulkEditForm({ ...bulkEditForm, job_title: e.target.value })}
                placeholder="Ex.: Analista de TI"
                disabled={!bulkEditForm.applyJobTitle || isBulkProcessing || bulkProgress.done}
              />
            </div>
            <div className="space-y-2 border rounded p-3">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="applyPhone"
                  checked={bulkEditForm.applyPhone}
                  onCheckedChange={(c) => setBulkEditForm({ ...bulkEditForm, applyPhone: Boolean(c) })}
                  disabled={isBulkProcessing || bulkProgress.done}
                />
                <Label htmlFor="applyPhone" className="cursor-pointer">Telefone</Label>
              </div>
              <Input
                value={bulkEditForm.phone}
                onChange={(e) => setBulkEditForm({ ...bulkEditForm, phone: e.target.value })}
                placeholder="(00) 00000-0000"
                disabled={!bulkEditForm.applyPhone || isBulkProcessing || bulkProgress.done}
              />
            </div>
            <div className="space-y-2 border rounded p-3">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="applyStatus"
                  checked={bulkEditForm.applyStatus}
                  onCheckedChange={(c) => setBulkEditForm({ ...bulkEditForm, applyStatus: Boolean(c) })}
                  disabled={isBulkProcessing || bulkProgress.done}
                />
                <Label htmlFor="applyStatus" className="cursor-pointer">Status</Label>
              </div>
              <Select
                value={bulkEditForm.status}
                onValueChange={(v) => setBulkEditForm({ ...bulkEditForm, status: v })}
                disabled={!bulkEditForm.applyStatus || isBulkProcessing || bulkProgress.done}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Ativo</SelectItem>
                  <SelectItem value="pending">Pendente</SelectItem>
                  <SelectItem value="blocked">Bloqueado</SelectItem>
                  <SelectItem value="inactive">Inativo</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <BulkProgressBlock progress={bulkProgress} />
          </div>
          <DialogFooter>
            {!bulkProgress.done ? (
              <>
                <Button variant="outline" onClick={() => setIsBulkEditOpen(false)} disabled={isBulkProcessing}>Cancelar</Button>
                <Button onClick={handleBulkEdit} disabled={isBulkProcessing}>
                  {isBulkProcessing ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                  OK — Aplicar
                </Button>
              </>
            ) : (
              <Button onClick={() => { setIsBulkEditOpen(false); setSelectedIds(new Set()); resetBulkProgress(); }}>
                <ThumbsUp className="mr-2 h-4 w-4" /> Concluído
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Block Dialog */}
      <Dialog open={isBulkBlockOpen} onOpenChange={(o) => { if (!isBulkProcessing) setIsBulkBlockOpen(o); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bloquear Usuários em Massa</DialogTitle>
            <DialogDescription>
              Bloquear o acesso de {selectedIds.size} usuário(s)? O administrador raiz <strong>{LOCKED_ADMIN_EMAIL}</strong> nunca é bloqueado.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="bg-red-50 p-3 rounded text-red-800 text-xs flex gap-2">
              <Ban className="h-4 w-4 shrink-0" />
              <p>Usuários bloqueados não conseguirão acessar o sistema até serem reativados.</p>
            </div>
            <BulkProgressBlock progress={bulkProgress} />
          </div>
          <DialogFooter>
            {!bulkProgress.done ? (
              <>
                <Button variant="outline" onClick={() => setIsBulkBlockOpen(false)} disabled={isBulkProcessing}>Cancelar</Button>
                <Button variant="destructive" onClick={handleBulkBlock} disabled={isBulkProcessing}>
                  {isBulkProcessing ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                  OK — Aplicar
                </Button>
              </>
            ) : (
              <Button onClick={() => { setIsBulkBlockOpen(false); setSelectedIds(new Set()); resetBulkProgress(); }}>
                <ThumbsUp className="mr-2 h-4 w-4" /> Concluído
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Inactivate Dialog */}
      <Dialog open={isBulkInactivateOpen} onOpenChange={(o) => { if (!isBulkProcessing) setIsBulkInactivateOpen(o); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Inativar Usuários em Massa</DialogTitle>
            <DialogDescription>
              Marcar como inativos {selectedIds.size} usuário(s)? O administrador raiz nunca é inativado.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="bg-gray-50 p-3 rounded text-gray-800 text-xs flex gap-2">
              <UserMinus className="h-4 w-4 shrink-0" />
              <p>Usuários inativos permanecem no sistema mas não podem acessar.</p>
            </div>
            <BulkProgressBlock progress={bulkProgress} />
          </div>
          <DialogFooter>
            {!bulkProgress.done ? (
              <>
                <Button variant="outline" onClick={() => setIsBulkInactivateOpen(false)} disabled={isBulkProcessing}>Cancelar</Button>
                <Button onClick={handleBulkInactivate} disabled={isBulkProcessing}>
                  {isBulkProcessing ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                  OK — Aplicar
                </Button>
              </>
            ) : (
              <Button onClick={() => { setIsBulkInactivateOpen(false); setSelectedIds(new Set()); resetBulkProgress(); }}>
                <ThumbsUp className="mr-2 h-4 w-4" /> Concluído
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Force Password Change Dialog */}
      <Dialog open={isBulkForcePwdOpen} onOpenChange={(o) => { if (!isBulkProcessing) setIsBulkForcePwdOpen(o); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Forçar Troca de Senha em Massa</DialogTitle>
            <DialogDescription>
              Os {selectedIds.size} usuário(s) selecionado(s) serão obrigados a definir uma nova senha no próximo login.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="bg-purple-50 p-3 rounded text-purple-800 text-xs flex gap-2">
              <Lock className="h-4 w-4 shrink-0" />
              <p>A senha atual continua válida apenas para o próximo login, onde será solicitada uma nova senha.</p>
            </div>
            <BulkProgressBlock progress={bulkProgress} />
          </div>
          <DialogFooter>
            {!bulkProgress.done ? (
              <>
                <Button variant="outline" onClick={() => setIsBulkForcePwdOpen(false)} disabled={isBulkProcessing}>Cancelar</Button>
                <Button onClick={handleBulkForcePasswordChange} disabled={isBulkProcessing}>
                  {isBulkProcessing ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                  OK — Aplicar
                </Button>
              </>
            ) : (
              <Button onClick={() => { setIsBulkForcePwdOpen(false); setSelectedIds(new Set()); resetBulkProgress(); }}>
                <ThumbsUp className="mr-2 h-4 w-4" /> Concluído
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk History Dialog */}
      <Dialog open={isBulkHistoryOpen} onOpenChange={setIsBulkHistoryOpen}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Histórico dos Usuários Selecionados</DialogTitle>
            <DialogDescription>
              Últimas ações registradas para os {selectedIds.size} usuário(s) selecionado(s).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {bulkHistoryLoading ? (
              <p className="text-center text-muted-foreground py-4">Carregando histórico...</p>
            ) : bulkHistoryLogs.length === 0 ? (
              <p className="text-center text-muted-foreground py-4">Nenhuma ação registrada para os selecionados.</p>
            ) : (
              bulkHistoryLogs.map((log: any) => {
                const u = (users || []).find((x: any) => x.id === log.user_id);
                return (
                  <div key={log.id} className="p-3 rounded-lg border bg-muted/30">
                    <div className="flex justify-between items-start mb-1">
                      <span className="font-semibold text-sm">
                        {u?.full_name || u?.email || log.user_id}
                        <span className="ml-2 text-xs text-muted-foreground capitalize font-normal">
                          {String(log.action || "").replace(/_/g, " ")}
                        </span>
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {format(new Date(log.created_at), "dd/MM/yy HH:mm:ss")}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">{log.description}</p>
                  </div>
                );
              })
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsBulkHistoryOpen(false)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Activate Dialog */}
      <Dialog open={isBulkActivateOpen} onOpenChange={(o) => { if (!isBulkProcessing) setIsBulkActivateOpen(o); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ativar Usuários em Massa</DialogTitle>
            <DialogDescription>
              Ativar {selectedIds.size} usuário(s) selecionado(s)? Eles voltarão a ter acesso ao sistema.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="bg-emerald-50 p-3 rounded text-emerald-800 text-xs flex gap-2">
              <CheckCircle className="h-4 w-4 shrink-0" />
              <p>O status será definido como "Ativo" e o acesso será liberado.</p>
            </div>
            <BulkProgressBlock progress={bulkProgress} />
          </div>
          <DialogFooter>
            {!bulkProgress.done ? (
              <>
                <Button variant="outline" onClick={() => setIsBulkActivateOpen(false)} disabled={isBulkProcessing}>Cancelar</Button>
                <Button onClick={handleBulkActivate} disabled={isBulkProcessing}>
                  {isBulkProcessing ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                  OK — Aplicar
                </Button>
              </>
            ) : (
              <Button onClick={() => { setIsBulkActivateOpen(false); setSelectedIds(new Set()); resetBulkProgress(); }}>
                <ThumbsUp className="mr-2 h-4 w-4" /> Concluído
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Deactivate Dialog */}
      <Dialog open={isBulkDeactivateOpen} onOpenChange={(o) => { if (!isBulkProcessing) setIsBulkDeactivateOpen(o); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Desativar Usuários em Massa</DialogTitle>
            <DialogDescription>
              Desativar {selectedIds.size} usuário(s)? Eles perderão acesso até serem reativados. O administrador raiz nunca é desativado.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="bg-slate-50 p-3 rounded text-slate-800 text-xs flex gap-2">
              <UserMinus className="h-4 w-4 shrink-0" />
              <p>O status será definido como "Inativo" e o acesso será bloqueado.</p>
            </div>
            <BulkProgressBlock progress={bulkProgress} />
          </div>
          <DialogFooter>
            {!bulkProgress.done ? (
              <>
                <Button variant="outline" onClick={() => setIsBulkDeactivateOpen(false)} disabled={isBulkProcessing}>Cancelar</Button>
                <Button onClick={handleBulkDeactivate} disabled={isBulkProcessing}>
                  {isBulkProcessing ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                  OK — Aplicar
                </Button>
              </>
            ) : (
              <Button onClick={() => { setIsBulkDeactivateOpen(false); setSelectedIds(new Set()); resetBulkProgress(); }}>
                <ThumbsUp className="mr-2 h-4 w-4" /> Concluído
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Delete Dialog */}
      <Dialog open={isBulkDeleteOpen} onOpenChange={(o) => { if (!isBulkProcessing) setIsBulkDeleteOpen(o); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir Usuários em Massa</DialogTitle>
            <DialogDescription>
              Excluir permanentemente {selectedIds.size} usuário(s)? Esta ação não pode ser desfeita. O administrador raiz nunca é excluído.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="bg-red-50 p-3 rounded text-red-800 text-xs flex gap-2">
              <Trash2 className="h-4 w-4 shrink-0" />
              <p>Os e-mails selecionados serão removidos do sistema de autenticação e da base de usuários.</p>
            </div>
            <BulkProgressBlock progress={bulkProgress} />
          </div>
          <DialogFooter>
            {!bulkProgress.done ? (
              <>
                <Button variant="outline" onClick={() => setIsBulkDeleteOpen(false)} disabled={isBulkProcessing}>Cancelar</Button>
                <Button variant="destructive" onClick={handleBulkDelete} disabled={isBulkProcessing}>
                  {isBulkProcessing ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                  OK — Excluir
                </Button>
              </>
            ) : (
              <Button onClick={() => { setIsBulkDeleteOpen(false); setSelectedIds(new Set()); resetBulkProgress(); }}>
                <ThumbsUp className="mr-2 h-4 w-4" /> Concluído
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BulkProgressBlock({ progress }: { progress: BulkProgress }) {
  if (!progress.active && !progress.done) return null;
  const pct = progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;
  return (
    <div className="space-y-2 rounded-md border bg-muted/40 p-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium">
          {progress.done ? "Processo concluído" : progress.label || "Processando..."}
        </span>
        <span className="text-muted-foreground">
          {progress.current}/{progress.total} ({pct}%)
        </span>
      </div>
      <Progress value={pct} />
      {progress.done && (
        <div className="flex items-center gap-2 pt-1 text-sm text-green-700">
          <ThumbsUp className="h-5 w-5" />
          <span>
            {progress.ok} sucesso{progress.ok !== 1 ? "s" : ""}
            {progress.fail > 0 ? `, ${progress.fail} falha(s)` : ""}.
          </span>
        </div>
      )}
    </div>
  );
}

function BulkResultDetails({ results }: { results: BulkItemResult[] | null }) {
  if (!results?.length) return null;
  const ok = results.filter((r) => r.ok).length;
  const fail = results.length - ok;
  return (
    <div className="rounded-md border bg-background p-3 space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold">Resumo detalhado</span>
        <span className="text-muted-foreground">{ok} sucesso(s) · {fail} falha(s)</span>
      </div>
      <div className="max-h-44 overflow-y-auto space-y-1">
        {results.map((r) => (
          <div key={r.userId} className="flex items-center gap-2 rounded bg-muted/30 px-2 py-1 text-xs">
            {r.ok ? (
              <CheckCircle className="h-3.5 w-3.5 shrink-0 text-green-600" />
            ) : (
              <Ban className="h-3.5 w-3.5 shrink-0 text-destructive" />
            )}
            <span className="min-w-0 flex-1 truncate">
              {r.name} <span className="text-muted-foreground">({r.email})</span>
            </span>
            {!r.ok && (
              <span className="max-w-[45%] truncate text-destructive">
                {normalizePasswordResetMessage(r.error, "Falha")}{r.rid ? ` · Auditoria ${r.rid}` : ""}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
