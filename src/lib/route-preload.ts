/**
 * Preload helpers for route chunks. Used to:
 *  - aquecer as rotas mais usadas logo após o primeiro paint (preloadCoreRoutes)
 *  - aquecer a rota específica de um item do menu ao passar o mouse / focar
 *    (prefetchRoute), reduzindo a chance de "Atualização Necessária" causada
 *    por carregamento tardio de chunk durante a navegação.
 *
 * Os imports aqui DEVEM espelhar exatamente os imports dinâmicos de src/App.tsx
 * para que o Vite resolva-os para o mesmo chunk.
 */

type Loader = () => Promise<unknown>;

const ROUTE_LOADERS: Record<string, Loader> = {
  "/dashboard": () => import("@/routes/dashboard"),
  "/chamados": () => import("@/routes/tickets/index"),
  "/chamados/novo": () => import("@/routes/tickets/new"),
  "/notificacoes": () => import("@/routes/notificacoes"),
  "/configuracoes": () => import("@/routes/settings"),
  "/configuracoes/sons-notificacao": () => import("@/routes/settings.notification-sounds"),
  "/status": () => import("@/pages/Status"),
  "/assets": () => import("@/routes/assets/index"),
  "/assets/new": () => import("@/routes/assets/new"),
  "/conhecimento": () => import("@/routes/knowledge/index"),
  "/admin/evaluations": () => import("@/routes/admin.evaluations"),
  "/email": () => import("@/routes/admin.email-settings"),
  "/admin/email-logs": () => import("@/routes/admin.email-logs"),
  "/admin/email-routing": () => import("@/routes/admin.email-routing"),
  "/admin/auth-logs": () => import("@/routes/admin.auth-logs"),
  "/admin/health": () => import("@/routes/admin.ai-logs"),
  "/admin/database-health": () => import("@/routes/admin.database-health"),
  "/admin/consistency": () => import("@/routes/admin.consistency"),
  "/admin/reports": () => import("@/routes/admin.reports"),
  "/admin/audit": () => import("@/routes/admin/audit"),
  "/admin/issue-reports": () => import("@/routes/admin.issue-reports"),
  "/admin/distribution-queue": () => import("@/routes/admin.distribution-queue"),
  "/admin/notification-monitor": () => import("@/routes/admin.notification-monitor"),
  "/admin/notification-log": () => import("@/routes/admin.notification-log"),
  "/admin/settings/notifications": () => import("@/routes/admin/notification-settings"),
  "/admin/notification-templates": () => import("@/routes/admin.notification-templates"),
  "/admin/storage-onedrive": () => import("@/routes/admin.storage-onedrive"),
  "/admin/sla": () => import("@/routes/admin.sla"),
};

const prefetched = new Set<string>();

/** Aquece o chunk associado a um caminho de menu. Idempotente e silencioso. */
export function prefetchRoute(path: string): void {
  if (!path || prefetched.has(path)) return;
  const loader = ROUTE_LOADERS[path];
  if (!loader) return;
  prefetched.add(path);
  loader().catch(() => {
    // Falha silenciosa: o safeLazy fará retry na hora da navegação real.
    prefetched.delete(path);
  });
}

/** Pré-carrega as rotas principais logo após o primeiro paint. */
export function preloadCoreRoutes(): Promise<unknown> {
  return Promise.allSettled(
    ["/dashboard", "/chamados", "/chamados/novo", "/notificacoes"].map((p) => {
      prefetched.add(p);
      return ROUTE_LOADERS[p]?.().catch(() => prefetched.delete(p));
    }),
  );
}
