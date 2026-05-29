import React, { Component, ErrorInfo, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ShieldAlert, RefreshCw, Home, LogIn } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.href = "/";
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
          <div className="max-w-md w-full glass-card p-8 text-center space-y-6 animate-in fade-in zoom-in duration-300">
            <div className="w-20 h-20 bg-destructive/10 rounded-full flex items-center justify-center mx-auto">
              <ShieldAlert className="w-10 h-10 text-destructive" />
            </div>
            
            <div className="space-y-2">
              <h1 className="text-2xl font-black tracking-tighter uppercase facom-text-shimmer">Ocorreu uma falha</h1>
              <p className="text-muted-foreground text-sm font-medium">
                Ocorreu uma falha ao carregar esta página. Isso pode ser devido a um erro temporário ou problema de conexão.
              </p>
            </div>

            {process.env.NODE_ENV === "development" && this.state.error && (
              <div className="p-4 bg-destructive/5 rounded-lg border border-destructive/10 text-left">
                <p className="text-[10px] font-mono text-destructive break-all">
                  {this.state.error.message}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 pt-4">
              <Button onClick={this.handleReset} className="font-bold w-full">
                <RefreshCw className="w-4 h-4 mr-2" />
                Tentar novamente
              </Button>
              
              <div className="grid grid-cols-2 gap-3">
                <Button variant="outline" onClick={() => window.location.href = "/login"} className="font-bold">
                  <LogIn className="w-4 h-4 mr-2" />
                  Ir para Login
                </Button>
                <Button variant="outline" onClick={() => window.location.href = "/dashboard"} className="font-bold">
                  <Home className="w-4 h-4 mr-2" />
                  Dashboard
                </Button>
              </div>
            </div>

            <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest">
              FACOM Service Desk Support
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
