import { createRootRouteWithContext, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SidebarProvider, Sidebar, SidebarContent, SidebarHeader, SidebarFooter, SidebarMenu, SidebarMenuItem, SidebarMenuButton } from "@/components/ui/sidebar";
import { LayoutDashboard, Ticket, FileText, Settings, LogOut, Bell, Search, User, Monitor, ShieldAlert, Wrench, Bot, Sparkles, Mail, Star } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { Footer } from "@/components/Footer";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import facomLogo from "@/assets/facom-logo.png";
import { motion, AnimatePresence } from "framer-motion";
import { NotificationBell } from "@/components/NotificationBell";
import { HelpAssistant } from "@/components/HelpAssistant";
import { HelpTooltip } from "@/components/HelpTooltip";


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
  
  const isAuthPage = location.pathname === "/login" || location.pathname === "/register" || location.pathname === "/verify-email" || location.pathname === "/forgot-password" || location.pathname === "/reset-password";

  useEffect(() => {
    // Salva o caminho relativo e a busca atual para restauração
    // Usamos window.location para garantir que estamos lidando com strings puras
    if (!loading && user && !isAuthPage) {
      const currentRoute = window.location.pathname + window.location.search + window.location.hash;
      localStorage.setItem('facom_last_valid_route', currentRoute);
    }
  }, [location.pathname, user, loading, isAuthPage]); // Removido location.search do array de dependência para evitar loops, mas salvo no corpo do efeito

  useEffect(() => {
    // Redireciona para login se não estiver autenticado e não estiver em uma página de auth
    if (!loading && !user && !isAuthPage) {
      console.log("Sistema: Sessão não encontrada. Redirecionando para login.");
      navigate({ to: "/login", replace: true });
      return;
    }
    
    // Se o usuário estiver autenticado e na página de auth, redireciona para a última rota ou home
    // EXCETO se o e-mail não estiver confirmado e ele estiver indo para a verificação
    if (!loading && user && isAuthPage && (user.email_confirmed || location.pathname !== "/verify-email")) {
      const lastRoute = localStorage.getItem('facom_last_valid_route');
      const currentFullRoute = window.location.pathname + window.location.search + window.location.hash;
      
      console.log("Sistema: Usuário autenticado em página de login. Redirecionando...");
      
      if (lastRoute && lastRoute !== currentFullRoute && !lastRoute.includes('/login')) {
        console.log("Sistema: Restaurando rota salva:", lastRoute);
        // Usar replace: true no navigate em vez de window.location.href para manter o estado do SPA
        navigate({ to: lastRoute as any, replace: true });
      } else {
        navigate({ to: "/", replace: true });
      }
    }
  }, [user, loading, isAuthPage, navigate]);

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background overflow-hidden relative">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(59,130,246,0.05)_0%,transparent_50%)] animate-pulse" />
        <div className="flex flex-col items-center gap-6 relative z-10">
          <motion.img
            src={facomLogo}
            alt="FACOM"
            initial={{ scale: 1, opacity: 1, rotate: 0 }}
            animate={{ 
              rotate: 360
            }}
            transition={{ 
              repeat: Infinity, 
              duration: 3, 
              ease: "linear"
            }}
            className="h-40 w-40 drop-shadow-[0_0_30px_rgba(232,93,58,0.4)]"
          />
          <div className="text-center">
            <p className="text-lg font-black uppercase tracking-[0.3em] facom-text-shimmer">Estamos restaurando sua página</p>
            <p className="text-[10px] text-muted-foreground font-bold mt-2 uppercase tracking-widest">Protocolo FACOM v2.0</p>
          </div>
        </div>
      </div>
    );
  }

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/login" });
  };

  if (isAuthPage) {
    return (
      <div className="min-h-screen bg-background text-foreground selection:bg-primary selection:text-primary-foreground">
        <Outlet />
        <Toaster position="top-right" />
      </div>
    );
  }

  if (user && user.status === "blocked") {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background p-4 text-center">
        <div className="max-w-md space-y-4">
          <img src={facomLogo} alt="FACOM" className="h-24 w-auto mx-auto object-contain mb-6" />
          <h1 className="text-2xl font-bold">Acesso Bloqueado</h1>
          <p className="text-muted-foreground">
            Seu usuário está bloqueado. Entre em contato com o administrador do sistema para mais informações.
          </p>
          <Button onClick={handleLogout} variant="outline" className="w-full">
            <LogOut className="mr-2 h-4 w-4" /> Sair
          </Button>
        </div>
      </div>
    );
  }

  if (user && !user.email_confirmed) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background p-4 text-center">
        <div className="max-w-md space-y-4">
          <img src={facomLogo} alt="FACOM" className="h-24 w-auto mx-auto object-contain mb-6" />
          <h1 className="text-2xl font-bold">E-mail não confirmado</h1>
          <p className="text-muted-foreground">
            Sua conta ainda não foi confirmada. Verifique seu e-mail e utilize o código enviado.
          </p>
          <Button onClick={() => navigate({ to: "/verify-email", search: { email: user.email } as any })} className="w-full">
            Informar Código
          </Button>
          <Button onClick={handleLogout} variant="ghost" className="w-full">
            Sair
          </Button>
        </div>
      </div>
    );
  }

  if (!user && !isAuthPage) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
          <p className="text-sm font-bold animate-pulse">Redirecionando para login...</p>
        </div>
      </div>
    );
  }

  const isAdmin = role === 'administrador';

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-primary selection:text-primary-foreground relative overflow-hidden">
      {/* Futuristic Background Elements */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/5 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-facom-orange/5 rounded-full blur-[120px]" />
      </div>

      <SidebarProvider>
        <div className="flex min-h-screen w-full relative z-10">
          <Sidebar collapsible="icon" className="border-r border-primary/5 glass-card">
            <SidebarHeader className="p-6 flex flex-row items-center gap-3">
              <motion.img 
                whileHover={{ rotate: 360, scale: 1.1 }}
                transition={{ duration: 0.8, type: "spring" }}
                src={facomLogo} 
                alt="FACOM" 
                className="h-10 w-10 shrink-0 drop-shadow-lg" 
              />
              <span className="font-black text-xl group-data-[collapsible=icon]:hidden tracking-tighter uppercase text-center flex flex-col">
                <span className="facom-text-shimmer">CHAMADOS</span>
                <span className="facom-text-shimmer-reverse">FACOM</span>
              </span>
            </SidebarHeader>
            <SidebarContent className="px-3">
              <SidebarMenu className="gap-2">
                {[
                  { label: "Dashboard", icon: LayoutDashboard, to: "/" },
                  { label: "Chamados", icon: Ticket, to: "/tickets/" },
                  { label: "Avaliações", icon: Star, to: "/admin/evaluations", adminOnly: true },
                  { label: "Notificações", icon: Mail, to: "/admin/email-settings", adminOnly: true },
                  { label: "Ativos", icon: Monitor, to: "/assets/" },
                  { label: "Conhecimento", icon: FileText, to: "/knowledge/" },
                ].map((item) => {
                  if (item.adminOnly && !isAdmin) return null;
                  const isExactlyActive = location.pathname === item.to;
                  // For sub-paths, we only want to match if it's not a generic admin path unless it's the specific menu item
                  const isSubActive = item.to !== "/" && item.to !== "/admin/" && location.pathname.startsWith(item.to);
                  
                  return (
                    <SidebarMenuItem key={item.to}>
                      <SidebarMenuButton 
                        tooltip={item.label} 
                        isActive={isExactlyActive || isSubActive} 
                        onClick={() => navigate({ to: item.to as any })}
                        className="h-12 rounded-xl transition-all duration-300 hover:bg-primary/10 data-[active=true]:bg-primary data-[active=true]:text-primary-foreground data-[active=true]:shadow-lg data-[active=true]:shadow-primary/20"
                      >
                        <HelpTooltip elementKey={`menu-${item.label.toLowerCase()}`}>
                          <item.icon />
                        </HelpTooltip>
                        <span className="font-bold">{item.label}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
                
                {isAdmin && (
                  <div className="mt-6 space-y-2">
                    <p className="px-4 text-[10px] font-black uppercase tracking-[0.2em] opacity-40 group-data-[collapsible=icon]:hidden">Administração</p>
                    <SidebarMenuItem>
                      <SidebarMenuButton 
                        tooltip="Manutenção" 
                        isActive={location.pathname === "/admin/"} 
                        onClick={() => navigate({ to: "/admin/" })}
                        className="h-12 rounded-xl transition-all duration-300 hover:bg-primary/10 data-[active=true]:bg-primary data-[active=true]:text-primary-foreground"
                      >
                        <Wrench />
                        <span className="font-bold">Manutenção</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                      <SidebarMenuButton 
                        tooltip="IA Central" 
                        isActive={location.pathname === "/admin/ai"} 
                        onClick={() => navigate({ to: "/admin/ai" })}
                        className="h-12 rounded-xl transition-all duration-300 hover:bg-primary/10 data-[active=true]:bg-primary data-[active=true]:text-primary-foreground"
                      >
                        <Bot />
                        <span className="font-bold">IA Central</span>
                        <Sparkles className="ml-auto h-3 w-3 text-facom-yellow animate-pulse group-data-[collapsible=icon]:hidden" />
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </div>
                )}
              </SidebarMenu>
            </SidebarContent>
            <SidebarFooter className="p-4 border-t border-primary/5">
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton 
                    tooltip="Configurações" 
                    isActive={location.pathname.startsWith("/settings")} 
                    onClick={() => navigate({ to: "/settings" as any })}
                    className="h-11 rounded-xl transition-all duration-300 hover:bg-primary/10"
                  >
                    <Settings />
                    <span className="font-bold">Configurações</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton 
                    tooltip="Sair" 
                    onClick={handleLogout}
                    className="h-11 rounded-xl transition-all duration-300 hover:bg-destructive/10 hover:text-destructive"
                  >
                    <LogOut />
                    <span className="font-bold">Sair do Sistema</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarFooter>
          </Sidebar>
          
          <main className="flex-1 flex flex-col min-w-0 bg-transparent">
            <header className="h-20 border-b border-primary/5 flex items-center justify-between px-8 sticky top-0 bg-background/60 backdrop-blur-xl z-20">
              <div className="flex items-center gap-6 flex-1">
                <div className="relative w-full max-w-xl group">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                  <Input
                    type="search"
                    placeholder="Pesquisar em toda a rede FACOM..."
                    className="h-12 pl-12 bg-primary/5 border-transparent focus:bg-background focus:ring-primary/20 rounded-2xl transition-all text-sm font-medium"
                  />
                </div>
              </div>
              <div className="flex items-center gap-6">
                <NotificationBell />
                
                <div className="flex items-center gap-4 pl-6 border-l border-primary/10">
                  <div className="text-right hidden md:block">
                    <p className="text-sm font-black tracking-tight text-foreground">{user?.full_name || user?.email}</p>
                    <div className="flex items-center justify-end gap-1.5 mt-0.5">
                      <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{user?.job_title || "Solicitante"}</p>
                    </div>
                  </div>
                  <motion.div whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}>
                    <Avatar className="h-11 w-11 border-2 border-primary/20 shadow-lg ring-4 ring-primary/5 cursor-pointer">
                      <AvatarImage src={user?.avatar_url || ""} />
                      <AvatarFallback className="bg-primary text-primary-foreground font-black">{user?.full_name?.charAt(0) || "U"}</AvatarFallback>
                    </Avatar>
                  </motion.div>
                </div>
              </div>
            </header>
            
            <div className="p-8 flex-1 relative">
              <AnimatePresence mode="wait">
                <motion.div
                  key={location.pathname}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  transition={{ duration: 0.3, ease: "easeOut" }}
                >
                  <Outlet />
                </motion.div>
              </AnimatePresence>
            </div>
            
            <div className="mt-auto">
              <Footer />
            </div>
          </main>
          <HelpAssistant />
        </div>
        <Toaster closeButton position="top-right" expand={false} richColors />
      </SidebarProvider>
    </div>
  );
}