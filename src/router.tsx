import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { Button } from "@/components/ui/button";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    defaultNotFoundComponent: () => {
      return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 p-8 text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
          <h2 className="text-2xl font-bold">Estamos restaurando sua página</h2>
          <p className="text-muted-foreground">Se a página não carregar em alguns segundos, tente as opções abaixo:</p>
          <div className="flex gap-4 mt-4">
            <Button onClick={() => window.location.reload()}>Recarregar</Button>
            <Button variant="outline" onClick={() => window.history.back()}>Voltar</Button>
            <Button variant="ghost" onClick={() => window.location.href = '/'}>Ir ao Dashboard</Button>
          </div>
        </div>
      );
    },
  });

  return router;
};
