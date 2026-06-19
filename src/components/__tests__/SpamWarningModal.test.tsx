import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { SpamWarningModal } from "../SpamWarningModal";

// Mock framer-motion to avoid animation noise
vi.mock("framer-motion", () => ({
  motion: new Proxy(
    {},
    {
      get: () => (props: any) => <span {...props}>{props.children}</span>,
    }
  ),
  useReducedMotion: () => true,
}));

// Mock current user
vi.mock("@/hooks/use-current-user", () => ({
  useCurrentUser: () => ({ user: { id: "user-1" }, role: "user", loading: false }),
}));

// ---- Configurable supabase mock ----
const state = {
  listAlerts: [] as any[],
  increment: { should_show: true, view_count: 1, max_views: 3 } as any,
  dismissedAt: null as string | null,
  dismissCalls: 0,
  incrementCalls: 0,
};

vi.mock("@/integrations/supabase/client", () => {
  const rpc = vi.fn((fn: string, _args?: any) => {
    if (fn === "list_active_login_alerts") {
      return Promise.resolve({ data: state.listAlerts, error: null });
    }
    if (fn === "increment_user_alert_view") {
      state.incrementCalls += 1;
      return Promise.resolve({ data: state.increment, error: null });
    }
    if (fn === "dismiss_user_alert") {
      state.dismissCalls += 1;
      state.dismissedAt = new Date().toISOString();
      return Promise.resolve({ data: true, error: null });
    }
    return Promise.resolve({ data: null, error: null });
  });

  const from = vi.fn(() => ({
    select: () => ({
      eq: () => ({
        eq: () => ({
          maybeSingle: () =>
            Promise.resolve({
              data: state.dismissedAt ? { dismissed_at: state.dismissedAt } : null,
              error: null,
            }),
        }),
      }),
    }),
  }));

  return { supabase: { rpc, from } };
});

describe("SpamWarningModal — login/dismiss integration", () => {
  beforeEach(() => {
    state.listAlerts = [];
    state.increment = { should_show: true, view_count: 1, max_views: 3 };
    state.dismissedAt = null;
    state.dismissCalls = 0;
    state.incrementCalls = 0;
    localStorage.clear();
  });

  it("exibe o modal no login e mostra contador de exibições", async () => {
    render(<SpamWarningModal />);
    await waitFor(() => {
      expect(screen.getByTestId("alert-limit-indicator")).toHaveTextContent(
        /Exibição 1 de 3/
      );
    });
    expect(screen.getByTestId("alert-limit-indicator")).toHaveTextContent(
      /Restam 2 exibição/
    );
  });

  it("ao atingir max_views, mostra aviso de limite atingido", async () => {
    state.increment = { should_show: true, view_count: 3, max_views: 3 };
    render(<SpamWarningModal />);
    await waitFor(() => {
      const ind = screen.getByTestId("alert-limit-indicator");
      expect(ind).toHaveTextContent(/Exibição 3 de 3/);
      expect(ind).toHaveTextContent(/Limite de exibições atingido/i);
    });
  });

  it("ao clicar em 'Não mostrar novamente', chama dismiss e marca como dispensado", async () => {
    render(<SpamWarningModal />);
    const btn = await screen.findByTestId("dismiss-alert-btn");
    fireEvent.click(btn);

    await waitFor(() => {
      expect(state.dismissCalls).toBe(1);
    });
  });

  it("respeita dispensa prévia: não abre o modal novamente", async () => {
    state.dismissedAt = new Date().toISOString();
    state.increment = { should_show: false, view_count: 3, max_views: 3 };
    render(<SpamWarningModal />);
    await waitFor(() => {
      expect(state.incrementCalls).toBe(1);
    });
    expect(
      screen.queryByText(/ATENÇÃO: VERIFIQUE SEU LIXO ELETRÔNICO/i)
    ).not.toBeInTheDocument();
  });

  it("não exibe o modal quando should_show=false (limite ou dispensa no servidor)", async () => {
    state.increment = { should_show: false, view_count: 3, max_views: 3 };
    render(<SpamWarningModal />);
    await waitFor(() => {
      expect(state.incrementCalls).toBe(1);
    });
    // Dialog content não deve estar visível
    expect(
      screen.queryByText(/ATENÇÃO: VERIFIQUE SEU LIXO ELETRÔNICO/i)
    ).not.toBeInTheDocument();
  });
});
