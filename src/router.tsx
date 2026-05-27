import { QueryClient } from "@tanstack/react-query";
import { createRouter, createHashHistory } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { Button } from "@/components/ui/button";

const hashHistory = createHashHistory();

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
    history: hashHistory,
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    defaultNotFoundComponent: () => {
      return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 p-8 text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
          <h2 className="text-2xl font-bold uppercase tracking-tighter">Restaurando Conexão</h2>
          <p className="text-muted-foreground max-w-md">Estamos sintonizando a rota correta. Se o sistema não responder, utilize os controles abaixo.</p>
          <div className="flex flex-wrap justify-center gap-4 mt-4">
            <Button onClick={() => window.location.hash = '/'}>Painel Inicial</Button>
            <Button variant="outline" onClick={() => window.history.back()}>Voltar</Button>
            <Button variant="secondary" onClick={() => window.location.reload()}>Forçar Recarregamento</Button>
          </div>
        </div>
      );
    },
  });

  return router;
};
