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
      return (
        <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-background">
          <div className="max-w-md w-full text-center space-y-6">
            <div className="p-8 bg-destructive/5 rounded-2xl border border-destructive/10">
              <AlertCircle className="h-12 w-12 text-destructive mx-auto mb-4" />
              <h2 className="text-xl font-bold text-destructive uppercase mb-2">Ocorreu uma falha ao carregar esta página.</h2>
              <p className="text-sm text-muted-foreground">
                {this.state.error?.message || "Erro inesperado detectado."}
              </p>
            </div>
            <div className="flex flex-col gap-3">
              <Button onClick={() => window.location.href = '/login'} className="w-full h-12 font-bold flex items-center justify-center gap-2">
                <LogIn className="w-4 h-4" />
                Voltar para o Login
              </Button>
              <Button onClick={() => window.location.href = '/dashboard'} variant="secondary" className="w-full h-12 font-bold flex items-center justify-center gap-2">
                <Home className="w-4 h-4" />
                Ir para o Dashboard
              </Button>
              <Button onClick={() => window.location.reload()} variant="outline" className="w-full h-12 flex items-center justify-center gap-2">
                <RefreshCw className="h-4 w-4" />
                Tentar novamente
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
