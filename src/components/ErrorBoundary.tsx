import * as React from 'react';
import { AlertCircle, RefreshCcw } from 'lucide-react';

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
    // @ts-ignore
    this.state = {
      hasError: false,
      error: null
    };
  }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  private handleReset = () => {
    // @ts-ignore
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  public render() {
    // @ts-ignore
    if (this.state.hasError) {
      let displayMessage = 'Ocorreu um erro inesperado na aplicação.';
      let isPermissionError = false;

      try {
        // @ts-ignore
        if (this.state.error?.message) {
          // @ts-ignore
          const parsed = JSON.parse(this.state.error.message);
          if (parsed.error && (parsed.error.includes('permission') || parsed.error.includes('insufficient'))) {
            displayMessage = 'Erro de permissão no banco de dados. Por favor, verifique se você tem autorização para esta ação.';
            isPermissionError = true;
          }
        }
      } catch (e) {
        // Not a JSON error
      }

      return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-3xl shadow-2xl p-8 text-center space-y-6 border border-red-100">
            <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center mx-auto">
              <AlertCircle className="w-10 h-10 text-red-500" />
            </div>
            
            <div className="space-y-2">
              <h2 className="text-2xl font-black text-blue-900 uppercase">Ops! Algo deu errado</h2>
              <p className="text-gray-500 text-sm leading-relaxed">
                {displayMessage}
              </p>
            </div>

            {isPermissionError && (
              <div className="bg-amber-50 rounded-xl p-4 text-left border border-amber-100">
                <p className="text-[10px] font-bold text-amber-800 uppercase tracking-widest mb-1">Dica Técnica</p>
                <p className="text-xs text-amber-700">
                  Isso geralmente acontece quando as regras de segurança do Firebase bloqueiam a operação. 
                  Se você for o administrador, verifique as regras no console do Firebase.
                </p>
              </div>
            )}

            <button
              onClick={this.handleReset}
              className="w-full flex items-center justify-center gap-2 bg-blue-900 text-white py-3 rounded-xl font-bold hover:bg-blue-800 transition-colors shadow-lg"
            >
              <RefreshCcw className="w-4 h-4" /> RECARREGAR PÁGINA
            </button>
          </div>
        </div>
      );
    }

    // @ts-ignore
    return this.props.children;
  }
}
