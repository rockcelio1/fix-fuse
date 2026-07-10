import { NavLink, useNavigate } from "react-router-dom";
import { ShieldAlert, FileText, Database, FileBarChart2, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Navegação interna da área de Auditoria & LGPD. Fica dentro das páginas
 * (Auditoria de Segurança e telas LGPD) para desafogar o menu lateral.
 */
const ITEMS = [
  { to: "/configuracoes/auditoria-seguranca", label: "Auditoria de Segurança", icon: ShieldAlert },
  { to: "/admin/lgpd/registros", label: "LGPD · Registros", icon: FileText },
  { to: "/admin/lgpd/retencao", label: "LGPD · Retenção", icon: Database },
  { to: "/admin/lgpd/relatorio", label: "LGPD · Relatório", icon: FileBarChart2 },
];

export function LgpdSubnav() {
  const navigate = useNavigate();
  return (
    <nav className="flex flex-wrap items-center gap-2 border-b pb-3 mb-2">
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
