import { createRootRouteWithContext, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SidebarProvider, Sidebar, SidebarContent, SidebarHeader, SidebarFooter, SidebarMenu, SidebarMenuItem, SidebarMenuButton } from "@/components/ui/sidebar";
import { LayoutDashboard, Ticket, FileText, Settings, LogOut, Bell, Search, User, Monitor, ShieldAlert, Wrench, Bot } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { Footer } from "@/components/Footer";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import facomLogo from "@/assets/facom-logo.png";

interface RouterContext {
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootComponent,
});

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <RootLayout />
    </QueryClientProvider>
  );
}

function RootLayout() {
  const { user, role, loading } = useCurrentUser();
  const location = useLocation();
  const navigate = useNavigate();

  const isAuthPage = location.pathname === "/login" || location.pathname === "/register";

  useEffect(() => {
    if (!loading && !user && !isAuthPage) {
      console.log("No user found, redirecting to login");
      navigate({ to: "/login", replace: true });
    }
  }, [user, loading, isAuthPage, navigate]);

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
          <p className="text-sm font-medium text-muted-foreground">Carregando portal...</p>
        </div>
      </div>
    );
  }

  if (isAuthPage) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Outlet />
        <Toaster position="top-right" />
      </div>
    );
  }

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/login" });
  };

  const isAdmin = role === 'administrador';

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SidebarProvider>
        <div className="flex min-h-screen w-full">
          <Sidebar collapsible="icon">
            <SidebarHeader className="p-4 flex flex-row items-center gap-2">
              <img src={facomLogo} alt="FACOM" className="h-8 w-8 shrink-0" />
              <span className="font-bold text-lg group-data-[collapsible=icon]:hidden facom-text-shimmer">CHAMADOS FACOM</span>
            </SidebarHeader>
            <SidebarContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton tooltip="Dashboard" isActive={location.pathname === "/"} onClick={() => navigate({ to: "/" })}>
                    <LayoutDashboard />
                    <span>Dashboard</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton tooltip="Chamados" isActive={location.pathname.startsWith("/tickets")} onClick={() => navigate({ to: "/tickets" })}>
                    <Ticket />
                    <span>Chamados</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton tooltip="Ativos" isActive={location.pathname.startsWith("/assets")} onClick={() => navigate({ to: "/assets" })}>
                    <Monitor />
                    <span>Ativos</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton tooltip="Base de Conhecimento" isActive={location.pathname.startsWith("/knowledge")} onClick={() => navigate({ to: "/knowledge" })}>
                    <FileText />
                    <span>Conhecimento</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                {isAdmin && (
                  <>
                    <SidebarMenuItem>
                      <SidebarMenuButton 
                        tooltip="Manutenção" 
                        isActive={location.pathname.startsWith("/admin")} 
                        onClick={() => navigate({ to: "/admin" })}
                      >
                        <Wrench />
                        <span>Manutenção</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                      <SidebarMenuButton 
                        tooltip="IA" 
                        isActive={location.pathname.startsWith("/admin/ai")} 
                        onClick={() => navigate({ to: "/admin/ai" })}
                      >
                        <Bot />
                        <span>IA</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </>
                )}
              </SidebarMenu>
            </SidebarContent>
            <SidebarFooter>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton tooltip="Configurações" isActive={location.pathname.startsWith("/settings")} onClick={() => navigate({ to: "/settings" as any })}>
                    <Settings />
                    <span>Configurações</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton tooltip="Sair" onClick={handleLogout}>
                    <LogOut />
                    <span>Sair</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarFooter>
          </Sidebar>
          <main className="flex-1 bg-background flex flex-col">
            <header className="h-16 border-b flex items-center justify-between px-6 sticky top-0 bg-background/95 backdrop-blur z-10">
              <div className="flex items-center gap-4 flex-1">
                <div className="relative w-full max-w-md">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="search"
                    placeholder="Pesquisar chamados, ativos..."
                    className="pl-9 bg-muted/50 border-none"
                  />
                </div>
              </div>
              <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" className="relative">
                  <Bell className="h-5 w-5" />
                  <span className="absolute top-2 right-2 h-2 w-2 bg-destructive rounded-full" />
                </Button>
                <div className="flex items-center gap-3 pl-4 border-l">
                  <div className="text-right hidden sm:block">
                    <p className="text-sm font-medium leading-none text-foreground">{user?.full_name || user?.email}</p>
                    <p className="text-xs text-muted-foreground mt-1 capitalize">{user?.job_title || "Solicitante"}</p>
                  </div>
                  <Avatar>
                    <AvatarImage src={user?.avatar_url || ""} />
                    <AvatarFallback>{user?.full_name?.charAt(0) || "U"}</AvatarFallback>
                  </Avatar>
                </div>
              </div>
            </header>
            <div className="p-6 overflow-auto">
              <Outlet />
            </div>
            <Footer />
          </main>
        </div>
        <Toaster />
      </SidebarProvider>
    </div>
  );
}
