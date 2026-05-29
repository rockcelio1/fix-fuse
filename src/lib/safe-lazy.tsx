import { lazy as reactLazy, ComponentType } from 'react';

/**
 * A wrapper around React.lazy that handles "Failed to fetch dynamically imported module" errors
 * by forcing a page reload once. This is a common issue when a new version of the app is 
 * deployed and the browser tries to load a chunk that no longer exists with the old hash.
 */
export function safeLazy<T extends ComponentType<any>>(importFn: () => Promise<{ default: T }>) {
  return reactLazy(async () => {
    try {
      const result = await importFn();
      // On successful load, clear the reload flag if it exists
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('chunk-error-reloaded');
      }
      return result;
    } catch (error: any) {
      console.error('Lazy load error detected:', error);
      
      if (typeof window === 'undefined') throw error;

      // Check for common chunk load error messages
      const errorMsg = error.message || '';
      const isChunkError = 
        errorMsg.includes('Failed to fetch dynamically imported module') ||
        errorMsg.includes('Loading chunk failed') ||
        errorMsg.includes('Importing a module script failed') ||
        error.name === 'ChunkLoadError';

      if (isChunkError) {
        const hasReloaded = sessionStorage.getItem('chunk-error-reloaded');
        
        if (!hasReloaded) {
          sessionStorage.setItem('chunk-error-reloaded', 'true');
          console.warn('Chunk load error detected. Forcing page reload to sync assets...');
          window.location.reload();
          
          // Return a never-resolving promise to keep the UI in Suspense state while the page reloads
          return new Promise(() => {}) as Promise<{ default: T }>;
        }
      }

      // If it's not a chunk error or we already tried reloading, pass it to ErrorBoundary
      throw error;
    }
  });
}
