import React, { ComponentType, createElement, useRef } from 'react';

/**
 * A wrapper around React.lazy semantics that:
 *  - retries failed dynamic imports with backoff
 *  - re-attempts the import when a fresh instance mounts (e.g. ErrorBoundary
 *    "Tentar novamente"), unlike React.lazy which caches rejection forever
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

type Status = 'pending' | 'fulfilled' | 'rejected';

export type LazyWithPreload<T extends ComponentType<any>> =
  React.ComponentType<React.ComponentProps<T>> & {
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
        console.warn(
          `Lazy import failed (attempt ${attempt}/${maxAttempts}):`,
          err?.message || err,
        );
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

  const reset = () => {
    status = 'pending';
    pending = null;
    error = null;
  };

  const LazyComponent = ((props: React.ComponentProps<T>) => {
    // Record the module status the FIRST time this instance renders so we can
    // distinguish "I started the failing load" (propagate error to the
    // boundary) from "I mounted into an already-rejected module" (retry).
    const initialStatusRef = useRef<Status | null>(null);
    if (initialStatusRef.current === null) initialStatusRef.current = status;

    if (status === 'rejected') {
      if (initialStatusRef.current === 'pending') {
        // This instance owns the failed load — surface the error to the
        // nearest ErrorBoundary so the user gets a retry UI.
        throw error;
      }
      // Fresh mount (post-retry) into rejected state — reset and reload.
      reset();
    }

    if (status === 'fulfilled' && resolved) {
      return createElement(resolved.default, props);
    }

    // Pending — suspend.
    throw start();
  }) as LazyWithPreload<T>;

  LazyComponent.preload = () => start();
  (LazyComponent as any).displayName = 'SafeLazy';
  return LazyComponent;
}
