import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { Button } from "@/components/ui/button";
import { useEffect } from "react";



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
    trailingSlash: 'never',
    defaultPreloadStaleTime: 0,
    // Garante que o roteamento seja resiliente a barras finais e casos sensitivos
    caseSensitive: false,
    defaultNotFoundComponent: () => {
      // Automatic recovery: if route not found, redirect to home after 1.5 seconds
      useEffect(() => {
        const timer = setTimeout(() => {
          if (window.location.pathname !== '/') {
            window.location.href = '/';
          }
        }, 1500);
        return () => clearTimeout(timer);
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
            <h2 className="text-4xl font-black uppercase tracking-tighter facom-text-shimmer">Validando Acesso</h2>
            <p className="text-muted-foreground font-semibold text-lg">
              Estamos preparando seu painel de chamados.
            </p>
            <div className="pt-4 flex flex-col gap-2">
              <p className="text-xs opacity-50 font-bold uppercase tracking-widest">Sincronizando com a rede FACOM</p>
              <div className="w-full bg-primary/10 h-1.5 rounded-full overflow-hidden">
                <div className="bg-primary h-full animate-pulse" style={{ width: '100%' }}></div>
              </div>
            </div>
          </div>
          <Button 
            size="lg" 
            className="mt-8 font-black px-10 rounded-2xl btn-3d-ai" 
            onClick={() => window.location.href = '/'}
          >
            VOLTAR AO INÍCIO AGORA
          </Button>
        </div>
      );
    },
  });

  return router;
};