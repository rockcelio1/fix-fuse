import { NavLink, useNavigate } from "react-router-dom";
import { Activity, Database, ShieldAlert, Inbox, Mail, Bell, ArrowLeft, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Subnavegação administrativa dentro da tela de Configurações.
 * Concentra atalhos que antes ficavam soltos no menu lateral.
 */
const ITEMS = [
  { to: "/admin/health", label: "Saúde & Backup", icon: Activity },
  { to: "/admin/database-health", label: "Saúde do Banco", icon: Database },
  { to: "/admin/consistency", label: "Consistência", icon: ShieldAlert },
  { to: "/admin/distribution-queue", label: "Fila de Distribuição", icon: Inbox },
  { to: "/admin/notification-log", label: "Log de Notificações", icon: Mail },
  { to: "/admin/deeplink-audit", label: "Auditoria de Deep Links", icon: Link2 },
  { to: "/admin/settings/notifications", label: "Avisos & Alertas", icon: Bell },
];

export function SettingsAdminSubnav() {
  const navigate = useNavigate();
  return (
    <nav className="flex flex-wrap items-center gap-2 border-b pb-3">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/configuracoes"))}
        className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar
      </Button>
      {ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end
          className={({ isActive }) =>
            cn(
              "inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
              isActive
                ? "bg-primary text-primary-foreground border-primary shadow-sm"
                : "bg-background hover:bg-muted text-muted-foreground hover:text-foreground",
            )
          }
        >
          <item.icon className="h-4 w-4" />
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}
