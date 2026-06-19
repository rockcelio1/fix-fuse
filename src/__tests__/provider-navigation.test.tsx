import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route, Link } from "react-router-dom";
import { CurrentUserProvider, useCurrentUser } from "@/hooks/use-current-user";
import { ErrorBoundary } from "@/components/ErrorBoundary";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      onAuthStateChange: vi.fn().mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
      signOut: vi.fn(),
    },
  },
}));

function ProtectedPage({ name }: { name: string }) {
  const { loading } = useCurrentUser();
  return (
    <div>
      <h1>Página {name}</h1>
      <span data-testid={`loading-${name}`}>{String(loading)}</span>
      <Link to="/b">Ir para B</Link>
      <Link to="/a">Ir para A</Link>
    </div>
  );
}

describe("Navegação entre páginas protegidas com CurrentUserProvider", () => {
  it("nunca exibe 'Ocorreu uma falha ao carregar esta página' por erro de provider", async () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/a"]}>
        <CurrentUserProvider>
          <ErrorBoundary>
            <Routes>
              <Route path="/a" element={<ProtectedPage name="A" />} />
              <Route path="/b" element={<ProtectedPage name="B" />} />
            </Routes>
          </ErrorBoundary>
        </CurrentUserProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText("Página A")).toBeInTheDocument();
    expect(container.textContent ?? "").not.toContain(
      "Ocorreu uma falha ao carregar esta página",
    );
    expect(container.textContent ?? "").not.toContain(
      "must be used within CurrentUserProvider",
    );
  });
});
