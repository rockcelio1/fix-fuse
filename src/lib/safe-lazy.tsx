import { lazy as reactLazy, ComponentType } from 'react';

/**
 * A wrapper around React.lazy that:
 *  - retries failed dynamic imports with backoff
 *  - does NOT cache rejected promises (so ErrorBoundary "Try again" actually retries)
 *  - exposes a `preload()` to warm chunks ahead of navigation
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

export type LazyWithPreload<T extends ComponentType<any>> = React.LazyExoticComponent<T> & {
  preload: () => Promise<{ default: T }>;
};

export function safeLazy<T extends ComponentType<any>>(
  importFn: () => Promise<{ default: T }>,
): LazyWithPreload<T> {
  let cached: Promise<{ default: T }> | null = null;

  const load = async (): Promise<{ default: T }> => {
    const maxAttempts = 3;
    let lastError: any;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await importFn();
      } catch (error: any) {
        lastError = error;
        console.warn(`Lazy import failed (attempt ${attempt}/${maxAttempts}):`, error?.message || error);
        if (!isChunkLoadError(error) || attempt === maxAttempts) break;
        await delay(300 * attempt);
      }
    }
    throw lastError;
  };

  const getPromise = () => {
    if (!cached) {
      cached = load().catch((err) => {
        cached = null;
        throw err;
      });
    }
    return cached;
  };

  const Component = reactLazy(getPromise) as LazyWithPreload<T>;
  Component.preload = getPromise;
  return Component;
}
