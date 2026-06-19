import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => Promise.resolve({ data: [] }),
      insert: () => ({ then: (cb: any) => cb({ error: null }) }),
    }),
  },
}));

vi.mock("@/components/admin/ProfileAuditPanel", () => ({
  ProfileAuditPanel: () => null,
}));

const userMock = vi.fn();
vi.mock("@/hooks/use-current-user", () => ({
  useCurrentUser: () => userMock(),
}));

import ConsistencyPage from "../admin.consistency";

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/admin/consistency"]}>
      <ConsistencyPage />
    </MemoryRouter>,
  );

describe("ConsistencyPage guard", () => {
  beforeEach(() => userMock.mockReset());

  it("does not show 'Acesso negado' while user/role is still loading", () => {
    userMock.mockReturnValue({ user: null, role: null, loading: true });
    renderPage();
    expect(screen.queryByText(/Acesso negado/i)).toBeNull();
    expect(screen.getByText(/Carregando permissões/i)).toBeInTheDocument();
  });

  it("shows 'Acesso negado' for non-admin once loaded", () => {
    userMock.mockReturnValue({ user: { id: "u1" }, role: "solicitante", loading: false });
    renderPage();
    expect(screen.getByText(/Acesso negado/i)).toBeInTheDocument();
  });

  it("renders the page for admins", () => {
    userMock.mockReturnValue({ user: { id: "u1" }, role: "administrador", loading: false });
    renderPage();
    expect(screen.getByText(/Saúde do Sistema/i)).toBeInTheDocument();
  });
});
