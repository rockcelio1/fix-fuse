import { memo, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarFooter,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton,
} from "@/components/ui/sidebar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ChevronDown } from "lucide-react";
import {
  LayoutDashboard,
  Ticket,
  FileText,
  Settings,
  LogOut,
  Bell,
  Monitor,
  ShieldAlert,
  Mail,
  Star,
  Activity,
  AlertTriangle,
  Inbox,
  BellRing,
  Database,
  FileBarChart2,
  FileCode2,
  FolderTree,
} from "lucide-react";
import { motion } from "framer-motion";
import facomLogo from "@/assets/logo-facom-transparent.png";
import { HelpTooltip } from "@/components/HelpTooltip";
import { NewBadge } from "@/components/NewBadge";
import { useFeatureRelease } from "@/hooks/use-feature-releases";
import { useCurrentUserMenuPermissions } from "@/hooks/use-menu-permissions";
import { IssueReportButton } from "@/components/issue-reports/IssueReportButton";
import { prefetchRoute } from "@/lib/route-preload";
import { useIssueReportAlerts } from "@/hooks/use-issue-report-alerts";
import { useCurrentUser } from "@/hooks/use-current-user";


const handlePrefetch = (path: string) => () => prefetchRoute(path);

const MENU_ITEMS = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard, to: "/dashboard" },
  { key: "chamados", label: "Chamados", icon: Ticket, to: "/chamados" },
  { key: "avaliacoes", label: "Avaliações", icon: Star, to: "/admin/evaluations", adminOnly: true },
  { key: "email", label: "E-mail", icon: Mail, to: "/email", adminOnly: true },
  { key: "saude_backup", label: "Saúde & Backup", icon: Activity, to: "/admin/health", adminOnly: true },
  { key: "saude_db", label: "Saúde do Banco", icon: Database, to: "/admin/database-health", adminOnly: true },
  { key: "consistencia", label: "Consistência", icon: ShieldAlert, to: "/admin/consistency", adminOnly: true },
  { key: "relatorios", label: "Relatórios", icon: FileBarChart2, to: "/admin/reports", adminOnly: true },
  { key: "relatorios_erro", label: "Relatórios de Erro", icon: AlertTriangle, to: "/admin/issue-reports", adminOnly: true },
  { key: "fila_distribuicao", label: "Fila de Distribuição", icon: Inbox, to: "/admin/distribution-queue", adminOnly: true },
  { key: "monitor_notif", label: "Monitor Notificações", icon: BellRing, to: "/admin/notification-monitor", adminOnly: true },
  { key: "log_notif", label: "Log de Notificações", icon: Mail, to: "/admin/notification-log", adminOnly: true },
  { key: "config_notif", label: "Avisos & Alertas", icon: Bell, to: "/admin/settings/notifications", adminOnly: true },
  { key: "alertas_sistema", label: "Alertas do Sistema", icon: Bell, to: "/configuracoes/alertas-sistema", adminOnly: true },
  { key: "templates_notif", label: "Templates de Notificação", icon: FileCode2, to: "/admin/notification-templates", adminOnly: true },
  { key: "subcategorias", label: "Subcategorias", icon: FolderTree, to: "/configuracoes/subcategorias", adminOnly: true },
  {
    key: "auditoria_seguranca",
    label: "Auditoria de Segurança",
    icon: ShieldAlert,
    to: "/configuracoes/auditoria-seguranca",
    adminOnly: true,
    children: [
      { key: "lgpd_registros", label: "LGPD · Registros", icon: FileText, to: "/admin/lgpd/registros", adminOnly: true },
      { key: "lgpd_retencao", label: "LGPD · Retenção", icon: Database, to: "/admin/lgpd/retencao", adminOnly: true },
      { key: "lgpd_relatorio", label: "LGPD · Relatório", icon: FileBarChart2, to: "/admin/lgpd/relatorio", adminOnly: true },
    ],
  },
  { key: "ativos", label: "Ativos", icon: Monitor, to: "/assets" },
  { key: "conhecimento", label: "Conhecimento", icon: FileText, to: "/conhecimento" },
] as const;

interface Props {
  onLogout: () => void;
}

/**
 * Barra lateral memoizada. Usa o próprio useLocation para detectar a rota ativa,
 * de modo que apenas este componente re-renderize ao trocar de menu — o Layout
 * e o conteúdo da página não são remontados, melhorando a velocidade percebida.
 *
 * A duração da animação do logo é lida do CSS var `--processing-rotation-duration`
 * (definida globalmente em useProcessingDuration), evitando uma prop que mudaria
 * a cada fetch e quebraria o React.memo.
 */
function AppSidebarComponent({ onLogout }: Props) {
  const { canSee } = useCurrentUserMenuPermissions();
  const { role } = useCurrentUser();
  const isStaff = role === "administrador" || role === "tecnico";
  const { unviewedCount, markAllViewed } = useIssueReportAlerts(isStaff);
  const settingsRelease = useFeatureRelease("settings.users");
  const currentPath = typeof window !== "undefined" ? window.location.pathname : "";


  const items = useMemo(
    () => MENU_ITEMS.filter((item) => canSee({ key: item.key, label: item.label, adminOnly: (item as any).adminOnly })),
    [canSee],
  );

  return (
    <Sidebar collapsible="icon" className="border-r border-primary/5 glass-card">
      <SidebarHeader className="p-6 flex flex-row items-center gap-3">
        <motion.img
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 10, ease: "linear" }}
          whileHover={{ scale: 1.1 }}
          src={facomLogo}
          alt="FACOM"
          className="h-10 w-10 shrink-0 drop-shadow-lg"
        />
        <span className="font-black text-xl group-data-[collapsible=icon]:hidden tracking-tighter uppercase text-center flex flex-col">
          <span className="facom-text-shimmer">CHAMADOS</span>
          <span className="facom-text-shimmer-reverse">FACOM</span>
        </span>
      </SidebarHeader>
      <SidebarContent className="px-3">
        <SidebarMenu className="gap-2">
          {items.map((item) => {
            const isActive = currentPath === item.to || currentPath.startsWith(`${item.to}/`);
            const isIssueReports = item.key === "relatorios_erro";
            const shouldPulse = isIssueReports && unviewedCount > 0;
            const children = ((item as any).children as typeof MENU_ITEMS[number][] | undefined)?.filter((c) =>
              canSee({ key: c.key, label: c.label, adminOnly: (c as any).adminOnly }),
            );
            const hasChildren = !!children && children.length > 0;
            const childActive = hasChildren && children!.some((c) => currentPath === c.to || currentPath.startsWith(`${c.to}/`));

            const buttonInner = (
              <SidebarMenuButton
                asChild
                tooltip={item.label}
                isActive={isActive}
                data-menu-path={item.to}
                className="h-12 rounded-xl transition-all duration-300 hover:bg-primary/10 data-[active=true]:bg-primary data-[active=true]:text-primary-foreground data-[active=true]:shadow-lg data-[active=true]:shadow-primary/20"
              >
                <Link
                  to={item.to}
                  onMouseEnter={handlePrefetch(item.to)}
                  onFocus={handlePrefetch(item.to)}
                  onTouchStart={handlePrefetch(item.to)}
                  onClick={isIssueReports ? markAllViewed : undefined}
                >
                  <item.icon />
                  <span className="font-bold flex-1">{item.label}</span>
                  {isIssueReports && unviewedCount > 0 ? (
                    <span className="ml-auto inline-flex min-w-[1.5rem] items-center justify-center rounded-full bg-destructive px-2 py-0.5 text-[10px] font-black text-destructive-foreground shadow-md group-data-[collapsible=icon]:hidden">
                      {unviewedCount}
                    </span>
                  ) : null}
                </Link>
              </SidebarMenuButton>
            );

            return (
              <SidebarMenuItem key={item.to} className={shouldPulse ? "alert-ring-pulse" : undefined}>
                <HelpTooltip
                  elementKey={`menu-${item.key}`}
                  overrideData={{
                    title: item.label,
                    description: `Acessar a tela de ${item.label.toLowerCase()} do sistema.`,
                  }}
                >
                  {hasChildren ? (
                    <Collapsible defaultOpen={isActive || childActive} className="group/collapsible">
                      <div className="relative">
                        {buttonInner}
                        <CollapsibleTrigger
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-primary/10 group-data-[collapsible=icon]:hidden"
                          aria-label="Expandir submenu"
                        >
                          <ChevronDown className="h-4 w-4 transition-transform group-data-[state=open]/collapsible:rotate-180" />
                        </CollapsibleTrigger>
                      </div>
                      <CollapsibleContent>
                        <SidebarMenuSub>
                          {children!.map((child) => {
                            const childIsActive = currentPath === child.to || currentPath.startsWith(`${child.to}/`);
                            return (
                              <SidebarMenuSubItem key={child.to}>
                                <SidebarMenuSubButton asChild isActive={childIsActive}>
                                  <Link
                                    to={child.to}
                                    onMouseEnter={handlePrefetch(child.to)}
                                    onFocus={handlePrefetch(child.to)}
                                  >
                                    <child.icon className="h-4 w-4" />
                                    <span className="font-semibold">{child.label}</span>
                                  </Link>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                            );
                          })}
                        </SidebarMenuSub>
                      </CollapsibleContent>
                    </Collapsible>
                  ) : (
                    buttonInner
                  )}
                </HelpTooltip>
              </SidebarMenuItem>
            );
          })}

        </SidebarMenu>
      </SidebarContent>
      <SidebarFooter className="p-4 border-t border-primary/5">
        <SidebarMenu>
          <IssueReportButton variant="sidebar" />
          <SidebarMenuItem>
            <HelpTooltip
              elementKey="menu-configuracoes"
              overrideData={{
                title: "Configurações",
                description: "Ajuste suas preferências de perfil, sons, e configurações administrativas.",
              }}
            >
              <SidebarMenuButton
                asChild
                tooltip="Configurações"
                isActive={currentPath === "/configuracoes" || currentPath.startsWith("/configuracoes/")}
                data-menu-path="/configuracoes"
                className="h-11 rounded-xl transition-all duration-300 hover:bg-primary/10"
              >
                <Link
                  to="/configuracoes"
                  onMouseEnter={handlePrefetch("/configuracoes")}
                  onFocus={handlePrefetch("/configuracoes")}
                  onTouchStart={handlePrefetch("/configuracoes")}
                >
                  <Settings />
                  <span className="font-bold flex-1">Configurações</span>
                  <NewBadge
                    releasedAt={settingsRelease?.released_at}
                    ttlHours={settingsRelease?.ttl_hours ?? 12}
                    className="ml-1 group-data-[collapsible=icon]:hidden"
                  />
                </Link>
              </SidebarMenuButton>
            </HelpTooltip>
          </SidebarMenuItem>

          <SidebarMenuItem>
            <HelpTooltip
              elementKey="menu-sair"
              overrideData={{
                title: "Sair",
                description: "Encerra sua sessão atual de forma segura.",
              }}
            >
              <SidebarMenuButton
                tooltip="Sair"
                onClick={onLogout}
                className="h-11 rounded-xl transition-all duration-300 hover:bg-destructive/10 hover:text-destructive"
              >
                <LogOut />
                <span className="font-bold">Sair do Sistema</span>
              </SidebarMenuButton>
            </HelpTooltip>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

export const AppSidebar = memo(AppSidebarComponent);
