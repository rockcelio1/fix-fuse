import { lazy as reactLazy, ComponentType } from 'react';

/**
 * A wrapper around React.lazy that:
 *  - retries failed dynamic imports with backoff
 *  - does NOT cache rejected promises (so ErrorBoundary "Try again" actually retries)
 *  - keeps the shell/sidebar mounted instead of forcing a full reload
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

export function safeLazy<T extends ComponentType<any>>(importFn: () => Promise<{ default: T }>) {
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

  return reactLazy(() => {
    if (!cached) {
      cached = load().catch((err) => {
        // Clear cache so the next render attempts the import again
        cached = null;
        throw err;
      });
    }
    return cached;
  });
}
