import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, fireEvent, act } from "@testing-library/react";
import { Suspense } from "react";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { safeLazy } from "@/lib/safe-lazy";

// Simulate a route module that fails the first N attempts (including internal
// safeLazy retries) and then succeeds. We make the first call fail enough times
// to exhaust safeLazy's internal retries, forcing the ErrorBoundary to render.
function makeFlakyImport(failuresBeforeSuccess: number) {
  let calls = 0;
  const importFn = vi.fn(async () => {
    calls += 1;
    if (calls <= failuresBeforeSuccess) {
      const err = new Error("Failed to fetch dynamically imported module");
      throw err;
    }
    return {
      default: function LoadedRoute() {
        return <div data-testid="loaded-route">Conteúdo da rota</div>;
      },
    };
  });
  return { importFn, getCalls: () => calls };
}

describe("safeLazy + ErrorBoundary retry flow", () => {
  it("recovers and renders the route after the user clicks 'Tentar novamente'", { timeout: 15000 }, async () => {
    // safeLazy makes up to 3 internal attempts per load() call. We need MORE
    // than 3 failures total so the first load() fully fails (showing the
    // ErrorBoundary), and the second load() (post-retry) succeeds.
    const { importFn } = makeFlakyImport(3);
    const LazyRoute = safeLazy(importFn as any);

    render(
      <ErrorBoundary>
        <Suspense fallback={<div data-testid="suspense">loading…</div>}>
          <LazyRoute />
        </Suspense>
      </ErrorBoundary>,
    );

    // ErrorBoundary fallback appears after retries are exhausted.
    const retry = await screen.findByTestId("error-boundary-retry", {}, { timeout: 4000 });
    expect(retry).toBeInTheDocument();
    expect(screen.queryByTestId("loaded-route")).toBeNull();

    // Click retry — safeLazy clears its rejected-promise cache and re-imports.
    await act(async () => {
      fireEvent.click(retry);
    });

    await waitFor(
      () => expect(screen.getByTestId("loaded-route")).toBeInTheDocument(),
      { timeout: 4000 },
    );
    // ErrorBoundary UI is gone.
    expect(screen.queryByTestId("error-boundary-retry")).toBeNull();
  });
});
