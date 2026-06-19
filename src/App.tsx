import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom";
import { QueryClient, QueryClientProvider, useIsFetching, useIsMutating } from "@tanstack/react-query";
import { SidebarProvider, Sidebar, SidebarContent, SidebarHeader, SidebarFooter, SidebarMenu, SidebarMenuItem, SidebarMenuButton } from "@/components/ui/sidebar";
import { LayoutDashboard, Ticket, FileText, Settings, LogOut, Bell, Search, User, Monitor, ShieldAlert, Wrench, Bot, Sparkles, Mail, Star, Activity, Loader2, AlertTriangle, Inbox, BellRing, Database, Info, FileBarChart2, FileCode2, Volume2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { lazy, Suspense } from "react";
import { safeLazy } from "./lib/safe-lazy";


import { Toaster } from "@/components/ui/sonner";
import { NotificationPortal } from "@/components/ui/NotificationPortal";
import { Footer } from "@/components/Footer";

import { useCurrentUser } from "@/hooks/use-current-user";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import facomLogo from "@/assets/logo-facom-transparent.png";
import { motion, AnimatePresence } from "framer-motion";
import { NotificationBell } from "@/components/NotificationBell";
import { HelpAssistant } from "@/components/HelpAssistant";
import { HelpTooltip } from "@/components/HelpTooltip";
import { useLocation, useNavigate } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { NewBadge } from "@/components/NewBadge";
import { useFeatureRelease } from "@/hooks/use-feature-releases";
import { useCurrentUserMenuPermissions, SYSTEM_MENUS } from "@/hooks/use-menu-permissions";
import { IssueReportButton } from "@/components/issue-reports/IssueReportButton";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

// Lazy load components with error handling for chunk load failures
const LoginComponent = safeLazy(() => import("./routes/login"));
const RegisterComponent = safeLazy(() => import("./routes/register"));
const VerifyEmailComponent = safeLazy(() => import("./routes/verify-email"));
const DashboardComponent = safeLazy(() => import("./routes/dashboard"));
const TicketListPage = safeLazy(() => import("./routes/tickets/index"));
const TicketDetailsPage = safeLazy(() => import("./routes/tickets/$ticketId"));
const NewTicketPage = safeLazy(() => import("./routes/tickets/new"));
const EditTicketPage = safeLazy(() => import("./routes/tickets/edit.$ticketId"));
const SettingsPage = safeLazy(() => import("./routes/settings"));
const StatusPage = safeLazy(() => import("./pages/Status"));

const EvaluationsDashboard = safeLazy(() => import("./routes/admin.evaluations.tsx"));
const EmailSettingsPage = safeLazy(() => import("./routes/admin.email-settings.tsx"));
const EmailLogsPage = safeLazy(() => import("./routes/admin.email-logs.tsx"));
const EmailRoutingPage = safeLazy(() => import("./routes/admin.email-routing.tsx"));
const AuthLogsPage = safeLazy(() => import("./routes/admin.auth-logs.tsx"));
const HealthAndBackupPage = safeLazy(() => import("./routes/admin.ai-logs.tsx")); 
const DatabaseHealthPage = safeLazy(() => import("./routes/admin.database-health.tsx"));
const ConsistencyPage = safeLazy(() => import("./routes/admin.consistency.tsx"));
const ReportsPage = safeLazy(() => import("./routes/admin.reports.tsx"));
const ForgotPasswordPage = safeLazy(() => import("./routes/forgot-password.tsx"));
const ResetPasswordPage = safeLazy(() => import("./routes/reset-password.tsx"));
const AuthCallback = safeLazy(() => import("./routes/auth.callback"));
const AssetListPage = safeLazy(() => import("./routes/assets/index"));
const NewAssetPage = safeLazy(() => import("./routes/assets/new"));
const AssetDetailPage = safeLazy(() => import("./routes/assets/$assetId"));
const KnowledgeBasePage = safeLazy(() => import("./routes/knowledge/index"));
const KnowledgeArticlePage = safeLazy(() => import("./routes/knowledge/$articleId"));
const IssueReportsAdminPage = safeLazy(() => import("./routes/admin.issue-reports"));
const DistributionQueuePage = safeLazy(() => import("./routes/admin.distribution-queue.tsx"));
const NotificationMonitorPage = safeLazy(() => import("./routes/admin.notification-monitor"));
const NotificationLogPage = safeLazy(() => import("./routes/admin.notification-log"));
const NotificationSettingsPage = safeLazy(() => import("./routes/admin/notification-settings"));
const NotificacoesPage = safeLazy(() => import("./routes/notificacoes.tsx"));
const NotificationTemplatesPage = safeLazy(() => import("./routes/admin.notification-templates.tsx"));
const NotificationTemplatePreviewPage = safeLazy(() => import("./routes/admin.notification-template-preview.tsx"));
const StorageOneDrivePage = safeLazy(() => import("./routes/admin.storage-onedrive.tsx"));
const AdminSlaPage = safeLazy(() => import("./routes/admin.sla.tsx"));
const NotificationSoundPrefsPage = safeLazy(() => import("./routes/settings.notification-sounds.tsx"));
const AdminAuditPage = safeLazy(() => import("./routes/admin/audit"));
const UnsubscribePage = safeLazy(() => import("./routes/unsubscribe.tsx"));




const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 30,
      retry: 1,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
    },
    mutations: {
      retry: 0,
    },
  },
});

function useProcessingDuration() {
  const isFetching = useIsFetching();
  const isMutating = useIsMutating();
  const count = isFetching + isMutating;
  
  useEffect(() => {
    const duration = count === 0 ? 5 : Math.max(0.4, 3 / (1 + count));
    document.documentElement.style.setProperty('--processing-rotation-duration', `${duration}s`);
  }, [count]);

  if (count === 0) return 5;
  return Math.max(0.4, 3 / (1 + count));
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useCurrentUser();
  const navigate = useNavigate();
  const location = useLocation();
  const duration = useProcessingDuration();

  useEffect(() => {
    if (!loading && !user) {
      navigate("/login", { replace: true });
    } else if (
      !loading &&
      user &&
      (user as any).force_password_change &&
      location.pathname !== "/reset-password"
    ) {
      navigate("/reset-password", { replace: true });
    }
  }, [user, loading, navigate, location.pathname]);

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <motion.img
          src={facomLogo}
          alt="FACOM"
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration, ease: "linear" }}
          className="h-20 w-20"
        />
      </div>
    );
  }

  if (!user) return null;

  return <>{children}</>;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useCurrentUser();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && user) {
      navigate("/dashboard", { replace: true });
    }
  }, [user, loading, navigate]);

  if (loading) return null;
  if (user) return null;

  return <>{children}</>;
}

function CustomCursor() {
  const isFetching = useIsFetching();
  const isMutating = useIsMutating();
  const count = isFetching + isMutating;
  const [isVisible, setIsVisible] = useState(false);
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastPos = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      lastPos.current = { x: e.clientX, y: e.clientY };
      if (rafRef.current != null) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        const el = cursorRef.current;
        if (el) {
          el.style.transform = `translate3d(${lastPos.current.x - 15}px, ${lastPos.current.y - 15}px, 0)`;
        }
      });
    };
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  useEffect(() => {
    if (count > 0) {
      setIsVisible(true);
      document.body.style.cursor = 'none';
    } else {
      setIsVisible(false);
      document.body.style.cursor = 'auto';
    }
    return () => { document.body.style.cursor = 'auto'; };
  }, [count]);

  if (!isVisible) return null;

  const duration = Math.max(0.3, 1.5 / (1 + count));

  return (
    <div
      ref={cursorRef}
      style={{
        position: 'fixed',
        left: 0,
        top: 0,
        pointerEvents: 'none',
        zIndex: 9999,
        willChange: 'transform',
        animation: `spin ${duration}s linear infinite`,
      }}
    >
      <img src={facomLogo} className="w-8 h-8 drop-shadow-lg" alt="" />
    </div>
  );
}

function Layout() {
  const { user } = useCurrentUser();
  const navigate = useNavigate();
  const duration = useProcessingDuration();

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/login");
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground selection:bg-primary selection:text-primary-foreground relative overflow-hidden">
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/5 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-facom-orange/5 rounded-full blur-[120px]" />
      </div>

      <SidebarProvider>
        <div className="flex min-h-screen w-full relative z-10">
          <AppSidebar duration={duration} onLogout={handleLogout} />

          
          <main className="flex-1 flex flex-col min-w-0 bg-transparent">
            <header className="h-24 border-b border-primary/5 flex flex-col md:flex-row items-center justify-between px-8 sticky top-0 bg-background/60 backdrop-blur-xl z-20 gap-4 py-4 md:py-0">
              <div className="flex items-center gap-6 flex-1 w-full">
                <div className="relative w-full max-w-xl group">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                  <Input
                    type="search"
                    placeholder="Pesquisar em toda a rede FACOM..."
                    className="h-12 pl-12 bg-primary/5 border-transparent focus:bg-background focus:ring-primary/20 rounded-2xl transition-all text-sm font-medium"
                  />
                </div>
              </div>
              
              <div className="flex items-center gap-6 w-full md:w-auto justify-between md:justify-end">
                <div className="flex items-center gap-3">
                  <NotificationBell />
                  <div className="text-left md:text-right">
                    <p className="text-base font-black tracking-tighter text-primary uppercase leading-none">
                      {user?.full_name || user?.email}
                    </p>
                    <div className="flex items-center md:justify-end gap-1.5 mt-1">
                      <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-none">
                        {user?.job_title || "Solicitante"}
                      </p>
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center gap-4 pl-6 border-l border-primary/10">
                  <motion.div whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Avatar className="h-12 w-12 border-2 border-primary/20 shadow-lg ring-4 ring-primary/5 cursor-pointer">
                          <AvatarImage src={user?.avatar_url || ""} />
                          <AvatarFallback className="bg-primary text-primary-foreground font-black text-lg">
                            {user?.full_name?.charAt(0) || "U"}
                          </AvatarFallback>
                        </Avatar>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent side="bottom" align="end" className="w-56">
                        <DropdownMenuLabel>Minha Conta</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => navigate("/configuracoes")}>
                          <User className="mr-2 h-4 w-4" />
                          <span>Perfil</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => navigate("/configuracoes")}>
                          <Settings className="mr-2 h-4 w-4" />
                          <span>Configurações</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => navigate("/configuracoes/sons-notificacao")}>
                          <Volume2 className="mr-2 h-4 w-4" />
                          <span>Sons de Notificação</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={handleLogout} className="text-destructive">
                          <LogOut className="mr-2 h-4 w-4" />
                          <span>Sair</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </motion.div>
                </div>
              </div>
            </header>
            
            <div className="flex-1 p-8 relative">
              <Suspense fallback={
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 right-0 top-0 h-0.5 overflow-hidden"
                >
                  <div className="h-full w-1/3 bg-primary/70 animate-[loading-bar_1.1s_ease-in-out_infinite]" />
                </div>
              }>
                <Outlet />
              </Suspense>
            </div>

            <Footer />
          </main>
        </div>
        <CustomCursor />
        <HelpAssistant />
      </SidebarProvider>
      </div>
    </ErrorBoundary>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <NotificationPortal />
      <BrowserRouter>

        <Routes>
          <Route path="/login" element={<PublicRoute><LoginComponent /></PublicRoute>} />
          <Route path="/register" element={<PublicRoute><RegisterComponent /></PublicRoute>} />
          <Route path="/verify-email" element={<PublicRoute><VerifyEmailComponent /></PublicRoute>} />
          <Route path="/forgot-password" element={<PublicRoute><ForgotPasswordPage /></PublicRoute>} />
          <Route path="/reset-password" element={<ProtectedRoute><ResetPasswordPage /></ProtectedRoute>} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/unsubscribe" element={<UnsubscribePage />} />

          
          <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardComponent />} />
            <Route path="/chamados" element={<TicketListPage />} />
            <Route path="/chamados/:ticketId" element={<TicketDetailsPage />} />
            <Route path="/chamados/novo" element={<NewTicketPage />} />
            <Route path="/chamados/editar/:ticketId" element={<EditTicketPage />} />
            {/* Aliases para links externos (e-mails de notificação) */}
            <Route path="/tickets/:ticketId" element={<TicketDetailsPage />} />
            <Route path="/tickets/:ticketId/avaliar" element={<TicketDetailsPage />} />
            <Route path="/configuracoes" element={<SettingsPage />} />
            <Route path="/status" element={<StatusPage />} />
            <Route path="/admin/evaluations" element={<EvaluationsDashboard />} />
            <Route path="/email" element={<EmailSettingsPage />} />
            <Route path="/admin/email-logs" element={<EmailLogsPage />} />
            <Route path="/admin/email-routing" element={<EmailRoutingPage />} />
            <Route path="/admin/auth-logs" element={<AuthLogsPage />} />
            <Route path="/admin/health" element={<HealthAndBackupPage />} />
            <Route path="/admin/database-health" element={<DatabaseHealthPage />} />
            <Route path="/admin/consistency" element={<ConsistencyPage />} />
            <Route path="/admin/reports" element={<ReportsPage />} />
            <Route path="/admin/audit" element={<AdminAuditPage />} />
            <Route path="/admin/issue-reports" element={<IssueReportsAdminPage />} />
            <Route path="/admin/distribution-queue" element={<DistributionQueuePage />} />
            <Route path="/admin/notification-monitor" element={<NotificationMonitorPage />} />
            <Route path="/admin/notification-log" element={<NotificationLogPage />} />
            <Route path="/admin/settings/notifications" element={<NotificationSettingsPage />} />
            <Route path="/admin/notification-templates" element={<NotificationTemplatesPage />} />
            <Route path="/admin/notification-templates/:id/preview" element={<NotificationTemplatePreviewPage />} />
            <Route path="/admin/storage-onedrive" element={<StorageOneDrivePage />} />
            <Route path="/admin/sla" element={<AdminSlaPage />} />
            <Route path="/configuracoes/sons-notificacao" element={<NotificationSoundPrefsPage />} />
            <Route path="/assets" element={<AssetListPage />} />
            <Route path="/assets/new" element={<NewAssetPage />} />
            <Route path="/assets/:assetId" element={<AssetDetailPage />} />
            <Route path="/conhecimento" element={<KnowledgeBasePage />} />
            <Route path="/conhecimento/:articleId" element={<KnowledgeArticlePage />} />
            <Route path="/notificacoes" element={<NotificacoesPage />} />
            <Route path="/backup" element={<Navigate to="/admin/health" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
