import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { Button } from "@/components/ui/button";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";



export const getRouter = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 5, // 5 minutes
        retry: 1,
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    caseSensitive: false,
    defaultNotFoundComponent: () => {
      useEffect(() => {
        // Automatic recovery for system stability
        const checkAuth = async () => {
          const { data: { session } } = await supabase.auth.getSession();
          if (!session && window.location.pathname !== '/login') {
            window.location.href = '/login';
          } else if (session && window.location.pathname === '/') {
            window.location.href = '/dashboard';
          }
        };
        checkAuth();
      }, []);

      return (
        <div className="flex flex-col items-center justify-center min-h-screen gap-6 p-8 text-center bg-background">
          <div className="relative">
            <div className="animate-spin rounded-full h-20 w-20 border-b-4 border-primary"></div>
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="h-10 w-10 bg-primary/20 rounded-full animate-pulse"></div>
            </div>
          </div>
          <div className="space-y-4 max-w-md">
            <h2 className="text-4xl font-black uppercase tracking-tighter facom-text-shimmer">Página Não Encontrada</h2>
            <p className="text-muted-foreground font-semibold text-lg">
              A rota que você tentou acessar não existe ou foi movida.
            </p>
            <div className="pt-4 flex flex-col gap-2">
              <p className="text-xs opacity-50 font-bold uppercase tracking-widest">Sistema de Chamados FACOM</p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-4 mt-8">
            <Button 
              size="lg" 
              className="font-black px-10 rounded-2xl btn-3d-ai" 
              onClick={() => window.location.href = '/dashboard'}
            >
              IR PARA DASHBOARD
            </Button>
            <Button 
              size="lg" 
              variant="outline"
              className="font-black px-10 rounded-2xl border-2" 
              onClick={() => window.location.href = '/login'}
            >
              IR PARA LOGIN
            </Button>
          </div>
        </div>
      );
    },
  });

  return router;
};