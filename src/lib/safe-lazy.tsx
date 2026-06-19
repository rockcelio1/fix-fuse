import { lazy as reactLazy, ComponentType } from 'react';

/**
 * A wrapper around React.lazy that normalizes dynamic import errors without forcing
 * a full-page reload. Route-level ErrorBoundaries decide how to recover while the
 * shell/sidebar remains mounted.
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

      if (isChunkError) console.warn('Chunk load error detected. Keeping layout mounted and showing route error.');

      // If it's not a chunk error or we already tried reloading, pass it to ErrorBoundary
      throw error;
    }
  });
}
