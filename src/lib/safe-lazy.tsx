import React, { ComponentType, createElement } from 'react';

/**
 * A wrapper around React.lazy semantics that:
 *  - retries failed dynamic imports with backoff
 *  - does NOT cache rejected promises (so ErrorBoundary "Try again" actually retries)
 *  - exposes a `preload()` to warm chunks ahead of navigation
 *
 * We avoid `React.lazy` here because it caches the rejected state internally and
 * never re-invokes the loader on retry. Instead we implement the thenable
 * Suspense contract directly.
 */
function isChunkLoadError(error: any) {
  const msg = error?.message || '';
  return (
    error?.name === 'ChunkLoadError' ||
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Loading chunk failed') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('error loading dynamically imported module')
  );
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Status = 'pending' | 'fulfilled' | 'rejected';

export type LazyWithPreload<T extends ComponentType<any>> = React.ComponentType<React.ComponentProps<T>> & {
  preload: () => Promise<{ default: T }>;
};

export function safeLazy<T extends ComponentType<any>>(
  importFn: () => Promise<{ default: T }>,
): LazyWithPreload<T> {
  let status: Status = 'pending';
  let resolved: { default: T } | null = null;
  let error: unknown = null;
  let pending: Promise<{ default: T }> | null = null;

  const load = async (): Promise<{ default: T }> => {
    const maxAttempts = 3;
    let lastError: any;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await importFn();
      } catch (err: any) {
        lastError = err;
        console.warn(`Lazy import failed (attempt ${attempt}/${maxAttempts}):`, err?.message || err);
        if (!isChunkLoadError(err) || attempt === maxAttempts) break;
        await delay(300 * attempt);
      }
    }
    throw lastError;
  };

  const start = (): Promise<{ default: T }> => {
    if (!pending) {
      status = 'pending';
      pending = load().then(
        (mod) => {
          status = 'fulfilled';
          resolved = mod;
          return mod;
        },
        (err) => {
          status = 'rejected';
          error = err;
          throw err;
        },
      );
    }
    return pending;
  };

  const preload = () => start();

  const LazyComponent = ((props: React.ComponentProps<T>) => {
    if (status === 'fulfilled' && resolved) {
      return createElement(resolved.default, props);
    }
    if (status === 'rejected') {
      // Reset and retry on the next render cycle (e.g. ErrorBoundary "Try again").
      pending = null;
      const err = error;
      error = null;
      throw err;
    }
    // status === 'pending' — suspend
    throw start();
  }) as LazyWithPreload<T>;

  LazyComponent.preload = preload;
  (LazyComponent as any).displayName = 'SafeLazy';
  return LazyComponent;
}
