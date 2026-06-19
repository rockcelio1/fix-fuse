import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { useCurrentUser } from "@/hooks/use-current-user";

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

function Consumer() {
  const { user, role, loading } = useCurrentUser();
  return (
    <div>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="user">{user ? "yes" : "no"}</span>
      <span data-testid="role">{role ?? "none"}</span>
      <span>render-ok</span>
    </div>
  );
}

describe("useCurrentUser fora do CurrentUserProvider", () => {
  it("não lança erro e retorna fallback seguro (loading=true)", () => {
    expect(() => render(<Consumer />)).not.toThrow();
    expect(screen.getByText("render-ok")).toBeInTheDocument();
    expect(screen.getByTestId("loading").textContent).toBe("true");
    expect(screen.getByTestId("user").textContent).toBe("no");
    expect(screen.getByTestId("role").textContent).toBe("none");
  });

  it("expõe um refresh() no-op que resolve sem erro", async () => {
    let captured: ReturnType<typeof useCurrentUser> | null = null;
    function Capture() {
      captured = useCurrentUser();
      return null;
    }
    render(<Capture />);
    await expect(captured!.refresh()).resolves.toBeUndefined();
  });
});
