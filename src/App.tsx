import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom";
import { QueryClient, QueryClientProvider, useIsFetching, useIsMutating } from "@tanstack/react-query";
import { SidebarProvider } from "@/components/ui/sidebar";
import { memo, Suspense, useCallback, useLayoutEffect } from "react";
import { safeLazy } from "./lib/safe-lazy";
import { AppHeader } from "@/components/layout/AppHeader";
import { ScrollRestoration } from "@/components/layout/ScrollRestoration";
import { ScrollHints } from "@/components/layout/ScrollHints";


import { Toaster } from "@/components/ui/sonner";
import { NotificationPortal } from "@/components/ui/NotificationPortal";
import { Footer } from "@/components/Footer";

import { CurrentUserProvider, useCurrentUser } from "@/hooks/use-current-user";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import facomLogo from "@/assets/logo-facom-transparent.png";
import { motion } from "framer-motion";
import { HelpAssistant } from "@/components/HelpAssistant";
import { installToastBridge } from "@/lib/assistant-bus";
installToastBridge();

import { useLocation, useNavigate } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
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
const EvaluationPopupPage = safeLazy(() => import("./routes/tickets/avaliar.$ticketId"));
const SettingsPage = safeLazy(() => import("./routes/settings"));
const DiagnosticoResponsivoPage = safeLazy(() => import("./routes/diagnostico-responsivo"));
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
const DeeplinkAuditPage = safeLazy(() => import("./routes/admin.deeplink-audit"));
const NotificationSettingsPage = safeLazy(() => import("./routes/admin/notification-settings"));
const NotificacoesPage = safeLazy(() => import("./routes/notificacoes.tsx"));
const NotificationTemplatesPage = safeLazy(() => import("./routes/admin.notification-templates.tsx"));
const NotificationTemplatePreviewPage = safeLazy(() => import("./routes/admin.notification-template-preview.tsx"));
const StorageOneDrivePage = safeLazy(() => import("./routes/admin.storage-onedrive.tsx"));
const AdminSlaPage = safeLazy(() => import("./routes/admin.sla.tsx"));
const NotificationSoundPrefsPage = safeLazy(() => import("./routes/settings.notification-sounds.tsx"));
const AdminAuditPage = safeLazy(() => import("./routes/admin/audit"));
const UnsubscribePage = safeLazy(() => import("./routes/unsubscribe.tsx"));
const AlertasSistemaPage = safeLazy(() => import("./routes/configuracoes.alertas-sistema.tsx"));
const SubcategoriasAdminPage = safeLazy(() => import("./routes/configuracoes.subcategorias.tsx"));
const AuditoriaSegurancaPage = safeLazy(() => import("./routes/configuracoes.auditoria-seguranca.tsx"));
const AdminLgpdRecordsPage = safeLazy(() => import("./routes/admin.lgpd-records.tsx"));
const AdminLgpdRetentionPage = safeLazy(() => import("./routes/admin.lgpd-retention.tsx"));
const LgpdReportPage = safeLazy(() => import("./routes/admin.lgpd-report.tsx"));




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
      navigate("/login", {
        replace: true,
        state: { from: { pathname: location.pathname, search: location.search, hash: location.hash } },
      });
    } else if (
      !loading &&
      user &&
      (user as any).force_password_change &&
      location.pathname !== "/reset-password"
    ) {
      navigate("/reset-password", { replace: true });
    }
  }, [user, loading, navigate, location.pathname, location.search, location.hash]);

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="flex h-screen w-full items-center justify-center bg-background"
      >
        <motion.img
          src={facomLogo}
          alt=""
          aria-hidden="true"
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration, ease: "linear" }}
          className="h-20 w-20"
        />
        <span className="sr-only">Carregando sessão do usuário…</span>
      </div>
    );
  }

  if (!user) return null;

  return <>{children}</>;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useCurrentUser();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!loading && user) {
      const state = location.state as { from?: { pathname?: string; search?: string; hash?: string } } | null;
      const target = state?.from?.pathname
        ? `${state.from.pathname}${state.from.search ?? ""}${state.from.hash ?? ""}`
        : "/dashboard";
      navigate(target, { replace: true });
    }
  }, [user, loading, navigate, location.state]);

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

const GlobalProcessingEffects = memo(function GlobalProcessingEffects() {
  useProcessingDuration();
  return <CustomCursor />;
});

function SidebarActiveRouteSync() {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    const buttons = document.querySelectorAll<HTMLElement>("[data-menu-path]");
    buttons.forEach((button) => {
      const path = button.dataset.menuPath;
      const active = !!path && (pathname === path || pathname.startsWith(`${path}/`));
      button.dataset.active = String(active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
  }, [pathname]);

  return null;
}

const Layout = memo(function Layout() {
  const navigate = useNavigate();

  const handleLogout = useCallback(async () => {
    // Avisa o assistente para se despedir do usuário antes de encerrar a sessão.
    window.dispatchEvent(new CustomEvent("assistant:goodbye"));
    await new Promise((resolve) => setTimeout(resolve, 1800));
    await supabase.auth.signOut();
    navigate("/login");
  }, [navigate]);

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-primary selection:text-primary-foreground relative overflow-hidden">
        <div className="fixed inset-0 pointer-events-none z-0">
          <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/5 rounded-full blur-[120px]" />
          <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-facom-orange/5 rounded-full blur-[120px]" />
        </div>

        <SidebarProvider>
          <div className="flex min-h-screen w-full relative z-10">
            {/* Sidebar memoizada — não re-renderiza ao trocar de rota */}
            <AppSidebar onLogout={handleLogout} />
            <SidebarActiveRouteSync />

            <main className="flex-1 flex flex-col min-w-0 bg-transparent">
              <AppHeader />

              <div className="flex-1 p-8 relative">
                <ScrollRestoration />
                <LayoutContent />
              </div>

              <Footer />
            </main>
          </div>
          <GlobalProcessingEffects />
          <ScrollHints />
        </SidebarProvider>
      </div>

  );
});

/**
 * Conteúdo da rota atual. Isolado em um componente próprio para que apenas esta
 * subárvore re-renderize ao navegar pelo menu lateral — a sidebar permanece
 * intocada. O ErrorBoundary é resetado automaticamente a cada mudança de rota,
 * para que clicar em outro item do menu sempre tente carregar a nova página
 * sem exigir clique extra em "Tentar novamente".
 */
function LayoutContent() {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary resetKey={pathname}>
      <Suspense fallback={
        <div
          role="status"
          aria-live="polite"
          aria-busy="true"
          className="flex flex-col items-center justify-center gap-3 py-16 text-muted-foreground"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 top-0 h-0.5 overflow-hidden"
          >
            <div className="h-full w-1/3 bg-primary/70 animate-[loading-bar_1.1s_ease-in-out_infinite]" />
          </div>
          <motion.img
            src={facomLogo}
            alt=""
            aria-hidden="true"
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 1.2, ease: "linear" }}
            className="h-10 w-10 opacity-80"
          />
          <p className="text-sm font-medium">Carregando conteúdo…</p>
          <span className="sr-only">Carregando a tela solicitada. Aguarde.</span>
        </div>
      }>
        <Outlet />
      </Suspense>
    </ErrorBoundary>
  );
}


const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <NotificationPortal />
      <BrowserRouter>
        <CurrentUserProvider>
        <HelpAssistant />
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
            <Route path="/chamados/:ticketId/avaliar" element={<EvaluationPopupPage />} />
            {/* Aliases para links externos (e-mails de notificação) */}
            <Route path="/tickets/:ticketId" element={<TicketDetailsPage />} />
            <Route path="/tickets/:ticketId/avaliar" element={<EvaluationPopupPage />} />
            <Route path="/configuracoes" element={<SettingsPage />} />
            <Route path="/status" element={<StatusPage />} />
            <Route path="/diagnostico-responsivo" element={<DiagnosticoResponsivoPage />} />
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
            <Route path="/admin/deeplink-audit" element={<DeeplinkAuditPage />} />
            <Route path="/admin/settings/notifications" element={<NotificationSettingsPage />} />
            <Route path="/admin/notification-templates" element={<NotificationTemplatesPage />} />
            <Route path="/admin/notification-templates/:id/preview" element={<NotificationTemplatePreviewPage />} />
            <Route path="/admin/storage-onedrive" element={<StorageOneDrivePage />} />
            <Route path="/admin/sla" element={<AdminSlaPage />} />
            <Route path="/configuracoes/sons-notificacao" element={<NotificationSoundPrefsPage />} />
            <Route path="/configuracoes/alertas-sistema" element={<AlertasSistemaPage />} />
            <Route path="/configuracoes/subcategorias" element={<SubcategoriasAdminPage />} />
            <Route path="/configuracoes/auditoria-seguranca" element={<AuditoriaSegurancaPage />} />
            <Route path="/admin/lgpd/registros" element={<AdminLgpdRecordsPage />} />
            <Route path="/admin/lgpd/retencao" element={<AdminLgpdRetentionPage />} />
            <Route path="/admin/lgpd/relatorio" element={<LgpdReportPage />} />
            <Route path="/assets" element={<AssetListPage />} />
            <Route path="/assets/new" element={<NewAssetPage />} />
            <Route path="/assets/:assetId" element={<AssetDetailPage />} />
            <Route path="/conhecimento" element={<KnowledgeBasePage />} />
            <Route path="/conhecimento/:articleId" element={<KnowledgeArticlePage />} />
            <Route path="/notificacoes" element={<NotificacoesPage />} />
            <Route path="/backup" element={<Navigate to="/admin/health" replace />} />
          </Route>
        </Routes>
        </CurrentUserProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
