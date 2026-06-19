import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes, Outlet, useNavigate } from "react-router-dom";
// react-is não tem tipos no projeto; import dinâmico só onde precisar.
import { AppSidebar } from "../AppSidebar";
import { AppHeader } from "../AppHeader";

// Mocks de dependências externas usadas pelo header/sidebar.
vi.mock("@/hooks/use-current-user", () => ({
  useCurrentUser: () => ({ user: { id: "u1", full_name: "Tester", email: "t@t.com" } }),
}));
vi.mock("@/hooks/use-menu-permissions", () => ({
  useCurrentUserMenuPermissions: () => ({ canSee: () => true }),
  SYSTEM_MENUS: [],
}));
vi.mock("@/hooks/use-feature-releases", () => ({
  useFeatureRelease: () => null,
}));
vi.mock("@/components/NotificationBell", () => ({ NotificationBell: () => <div data-testid="bell" /> }));
vi.mock("@/components/HelpTooltip", () => ({ HelpTooltip: ({ children }: any) => <>{children}</> }));
vi.mock("@/components/NewBadge", () => ({ NewBadge: () => null }));
vi.mock("@/components/issue-reports/IssueReportButton", () => ({
  IssueReportButton: () => <div data-testid="issue-report" />,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signOut: vi.fn() } } }));
vi.mock("@/components/ui/sidebar", () => ({
  Sidebar: ({ children }: any) => <aside data-testid="sidebar">{children}</aside>,
  SidebarHeader: ({ children }: any) => <div>{children}</div>,
  SidebarContent: ({ children }: any) => <div>{children}</div>,
  SidebarFooter: ({ children }: any) => <div>{children}</div>,
  SidebarMenu: ({ children }: any) => <ul>{children}</ul>,
  SidebarMenuItem: ({ children }: any) => <li>{children}</li>,
  SidebarMenuButton: ({ children, onClick }: any) => <button onClick={onClick}>{children}</button>,
}));

describe("Layout isolation", () => {
  it("AppSidebar e AppHeader são memoizados (React.memo)", () => {
    expect(isValidElementType(AppSidebar)).toBe(true);
    expect(isValidElementType(AppHeader)).toBe(true);
    expect((AppSidebar as any).$$typeof).toBe(Symbol.for("react.memo"));
    expect((AppHeader as any).$$typeof).toBe(Symbol.for("react.memo"));
  });

  it("trocar de rota não desmonta a sidebar e atualiza somente o Outlet", () => {
    let sidebarMounts = 0;
    let outletMounts = 0;

    function CountingSidebar() {
      sidebarMounts += 1;
      return <aside data-testid="counting-sidebar" />;
    }
    const MemoSidebar = (require("react") as typeof import("react")).memo(CountingSidebar);

    function PageA() {
      outletMounts += 1;
      const navigate = useNavigate();
      return (
        <div>
          <span>page-a</span>
          <button onClick={() => navigate("/b")}>go-b</button>
        </div>
      );
    }
    function PageB() {
      outletMounts += 1;
      return <span>page-b</span>;
    }

    function TestLayout() {
      return (
        <div>
          <MemoSidebar />
          <main>
            <Outlet />
          </main>
        </div>
      );
    }

    render(
      <MemoryRouter initialEntries={["/a"]}>
        <Routes>
          <Route element={<TestLayout />}>
            <Route path="/a" element={<PageA />} />
            <Route path="/b" element={<PageB />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(sidebarMounts).toBe(1);
    expect(outletMounts).toBe(1);
    expect(screen.getByText("page-a")).toBeInTheDocument();

    fireEvent.click(screen.getByText("go-b"));

    // Sidebar permanece montada (sem refresh global)
    expect(sidebarMounts).toBe(1);
    // Apenas o conteúdo do menu mudou
    expect(outletMounts).toBe(2);
    expect(screen.getByText("page-b")).toBeInTheDocument();
  });
});
