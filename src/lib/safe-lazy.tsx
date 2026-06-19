import { lazy as reactLazy, ComponentType } from 'react';

/**
 * A wrapper around React.lazy that retries failed dynamic imports a few times
 * (with exponential backoff) before surfacing the error to the ErrorBoundary.
 * Keeps the shell/sidebar mounted instead of forcing a full reload.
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

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function safeLazy<T extends ComponentType<any>>(importFn: () => Promise<{ default: T }>) {
  return reactLazy(async () => {
    const maxAttempts = 3;
    let lastError: any;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const result = await importFn();
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem('chunk-error-reloaded');
        }
        return result;
      } catch (error: any) {
        lastError = error;
        console.warn(`Lazy import failed (attempt ${attempt}/${maxAttempts}):`, error?.message || error);

        if (!isChunkLoadError(error) || attempt === maxAttempts) break;
        await delay(300 * attempt);
      }
    }

    throw lastError;
  });
}
