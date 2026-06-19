/**
 * Preload helpers for the most-used route chunks. Called shortly after first
 * paint to reduce "Atualização Necessária" errors caused by late chunk fetches.
 *
 * Imports here MUST mirror the dynamic imports in src/App.tsx exactly so Vite
 * resolves them to the same chunk.
 */
export function preloadCoreRoutes(): Promise<unknown> {
  return Promise.allSettled([
    import('@/routes/dashboard'),
    import('@/routes/tickets/index'),
    import('@/routes/tickets/new'),
    import('@/routes/notificacoes'),
  ]);
}
