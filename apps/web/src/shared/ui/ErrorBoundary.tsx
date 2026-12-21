import { Component, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-stage p-6 text-t1">
          <div className="surface-card w-full max-w-md rounded-shell border border-border-strong bg-card p-6">
            <p className="text-xs font-semibold text-muted">Fondo Negro Primero</p>
            <h1 className="mt-1 text-lg font-semibold text-t1">Algo salió mal</h1>
            <p className="mt-2 text-xs text-t2">
              Ocurrió un error inesperado al renderizar la pantalla. Recarga la página para
              continuar.
            </p>
            <button
              type="button"
              onClick={() => {
                window.location.reload();
              }}
              className="mt-4 inline-flex h-9.5 items-center justify-center rounded-ctrl border border-t1 bg-t1 px-4 text-xs font-semibold text-card hover:opacity-90"
            >
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
