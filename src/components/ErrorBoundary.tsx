import React from 'react';
import { Button } from '@/components/ui/button';
import { AlertCircle, Home, LogIn, RefreshCw } from 'lucide-react';
import { dispatchSafeLazyReset } from '@/lib/safe-lazy';
import { logChunkLoadError } from '@/lib/client-error-log';

function navigateWithoutReload(path: string) {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new Event('popstate'));
}

interface Props {
  children: React.ReactNode;
  /**
   * Quando muda (ex.: pathname), reseta o ErrorBoundary automaticamente.
   * Garante que clicar em um item da sidebar tente renderizar a nova rota
   * sem clique extra e sem afetar o menu lateral.
   */
  resetKey?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      dispatchSafeLazyReset();
      this.setState({ hasError: false, error: null });
    }
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("Global Error Boundary caught an error:", error, errorInfo);

    // Chunk load errors após um deploy costumam ser causados por hashes de
    // chunks antigos no HTML em cache. Uma recarga forçada (uma única vez por
    // sessão para evitar loops) busca o index.html novo e resolve o problema
    // sem exigir Ctrl+F5 do usuário.
    const msg = error?.message || "";
    const isChunkError =
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Loading chunk failed') ||
      msg.includes('Importing a module script failed') ||
      msg.includes('error loading dynamically imported module');
    if (isChunkError && typeof window !== 'undefined') {
      // Registra o erro (URL + hash do chunk) para monitoramento antes de recarregar.
      logChunkLoadError(error, {
        component_stack: (errorInfo?.componentStack || '').slice(0, 2000),
        reset_key: this.props.resetKey ?? null,
      });
      try {
        const KEY = 'chunk-reload-attempted';
        if (!sessionStorage.getItem(KEY)) {
          sessionStorage.setItem(KEY, String(Date.now()));
          window.location.reload();
        }
      } catch { /* privacy mode: cai no fallback visual abaixo */ }
    }
  }

  render() {
    if (this.state.hasError) {
      const errorMsg = this.state.error?.message || "";
      const isChunkError = 
        errorMsg.includes('Failed to fetch dynamically imported module') ||
        errorMsg.includes('Loading chunk failed') ||
        errorMsg.includes('Importing a module script failed');

      return (
        <div role="alert" aria-live="assertive" className="min-h-screen flex flex-col items-center justify-center p-4 bg-background">
          <div className="max-w-md w-full text-center space-y-6">
            <div className="p-8 bg-destructive/5 rounded-2xl border border-destructive/10 shadow-xl">
              <AlertCircle className="h-12 w-12 text-destructive mx-auto mb-4 animate-pulse" />
              <h2 className="text-xl font-bold text-destructive uppercase mb-2">
                {isChunkError ? "Atualização Necessária" : "Ocorreu uma falha ao carregar esta página"}
              </h2>
              <div className="text-sm text-muted-foreground font-medium space-y-2">
                <p>
                  {isChunkError 
                    ? "Não foi possível carregar esta tela agora. O menu lateral foi preservado; tente abrir o conteúdo novamente." 
                    : (this.state.error?.message || "Erro inesperado detectado.")}
                </p>
                
                <div className="pt-4 border-t border-destructive/10 text-left">
                  <p className="text-xs font-bold uppercase mb-2">Passos de Diagnóstico:</p>
                  <ul className="text-xs list-disc pl-4 space-y-1 opacity-80">
                    <li>Verifique sua conexão com a internet.</li>
                    <li>Tente recarregar a página usando o botão abaixo.</li>
                    <li>Se persistir, limpe o cache do navegador (Ctrl+F5).</li>
                    <li>Verifique o <a href="/status" className="underline font-bold">Status do Sistema</a> para ver se há instabilidades.</li>
                  </ul>
                </div>
              </div>

            </div>
            
            <div className="flex flex-col gap-3">
              <Button
                onClick={() => {
                  if (isChunkError) {
                    // Recarga forçada: descarta o guard e busca novo index.html
                    try { sessionStorage.removeItem('chunk-reload-attempted'); } catch { /* ignore */ }
                    window.location.reload();
                    return;
                  }
                  dispatchSafeLazyReset();
                  this.setState({ hasError: false, error: null });
                }}
                aria-label="Tentar carregar novamente"
                data-testid="error-boundary-retry"
                className="w-full h-12 font-bold flex items-center justify-center gap-2 btn-3d-ai"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                {isChunkError ? "Recarregar agora" : "Tentar novamente"}
              </Button>

              {!isChunkError && (
                <>
                  <Button 
                    onClick={() => {
                      this.setState({ hasError: false, error: null });
                      navigateWithoutReload('/dashboard');
                    }} 
                    variant="secondary" 
                    className="w-full h-12 font-bold flex items-center justify-center gap-2"
                  >
                    <Home className="w-4 h-4" />
                    Ir para o Dashboard
                  </Button>
                  
                  <Button 
                    onClick={() => {
                      this.setState({ hasError: false, error: null });
                      navigateWithoutReload('/login');
                    }} 
                    variant="ghost" 
                    className="w-full h-12 font-bold flex items-center justify-center gap-2 opacity-70 hover:opacity-100"
                  >
                    <LogIn className="w-4 h-4" />
                    Voltar para o Login
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
