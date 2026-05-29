import React from 'react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Home, LogIn, RefreshCw } from 'lucide-react';

interface Props {
  children: React.ReactNode;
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

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("Global Error Boundary caught an error:", error, errorInfo);
    // You could also log this to your database here if needed
  }

  render() {
    if (this.state.hasError) {
      const errorMsg = this.state.error?.message || "";
      const isChunkError = 
        errorMsg.includes('Failed to fetch dynamically imported module') ||
        errorMsg.includes('Loading chunk failed') ||
        errorMsg.includes('Importing a module script failed');

      return (
        <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-background">
          <div className="max-w-md w-full text-center space-y-6">
            <div className="p-8 bg-destructive/5 rounded-2xl border border-destructive/10 shadow-xl">
              <AlertCircle className="h-12 w-12 text-destructive mx-auto mb-4 animate-pulse" />
              <h2 className="text-xl font-bold text-destructive uppercase mb-2">
                {isChunkError ? "Atualização Necessária" : "Ocorreu uma falha ao carregar esta página"}
              </h2>
              <p className="text-sm text-muted-foreground font-medium">
                {isChunkError 
                  ? "O sistema foi atualizado recentemente. Clique no botão abaixo para carregar a versão mais recente." 
                  : (this.state.error?.message || "Erro inesperado detectado.")}
              </p>
              {isChunkError && (
                <p className="text-xs text-muted-foreground mt-4 opacity-70">
                  Dica: Se o erro persistir, limpe o cache do seu navegador.
                </p>
              )}
            </div>
            
            <div className="flex flex-col gap-3">
              <Button 
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                  window.location.reload();
                }} 
                className="w-full h-12 font-bold flex items-center justify-center gap-2 btn-3d-ai"
              >
                <RefreshCw className="h-4 w-4" />
                {isChunkError ? "Atualizar Sistema" : "Tentar novamente"}
              </Button>

              {!isChunkError && (
                <>
                  <Button 
                    onClick={() => {
                      this.setState({ hasError: false, error: null });
                      window.location.href = '/dashboard';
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
                      window.location.href = '/login';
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
