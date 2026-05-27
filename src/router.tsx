import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { Button } from "@/components/ui/button";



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
      // Se não encontrar a rota, tentamos redirecionar para a home após um breve delay
      // ou mostramos um botão de recuperação
      return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6 p-8 text-center">
          <div className="relative">
            <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-primary"></div>
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="h-8 w-8 bg-primary/10 rounded-full animate-pulse"></div>
            </div>
          </div>
          <div className="space-y-2">
            <h2 className="text-3xl font-black uppercase tracking-tighter facom-text-shimmer">Rota não encontrada</h2>
            <p className="text-muted-foreground max-w-md font-medium">
              Não conseguimos localizar esta área do sistema. Isso pode ocorrer após uma atualização de segurança.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-4 mt-4">
            <Button size="lg" className="font-bold px-8 rounded-xl" onClick={() => window.location.href = '/'}>
              Voltar ao Início
            </Button>
            <Button size="lg" variant="outline" className="font-bold px-8 rounded-xl" onClick={() => window.history.back()}>
              Página Anterior
            </Button>
          </div>
        </div>
      );
    },
  });

  return router;
};
