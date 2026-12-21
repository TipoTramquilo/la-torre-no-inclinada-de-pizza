import { Moon, Sun } from 'lucide-react';
import type { LoginResponseContract } from '@almacen/contracts';
import { getApiBaseUrl } from '@/shared/http/http-client';
import { LoginForm } from './LoginForm';

interface LoginScreenProps {
  nightMode: boolean;
  oauthError: string | null;
  onToggleNightMode: () => void;
  onSuccess: (response: LoginResponseContract) => void;
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.4v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.39 14.33a7.2 7.2 0 0 1 0-4.66V6.57H1.4a12 12 0 0 0 0 10.86l3.99-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.4 6.57l3.99 3.1A7.16 7.16 0 0 1 12 4.75Z"
      />
    </svg>
  );
}

function MicrosoftIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 23 23" aria-hidden="true">
      <path fill="#F35325" d="M1 1h10v10H1z" />
      <path fill="#81BC06" d="M12 1h10v10H12z" />
      <path fill="#05A6F0" d="M1 12h10v10H1z" />
      <path fill="#FFBA08" d="M12 12h10v10H12z" />
    </svg>
  );
}

export function LoginScreen({
  nightMode,
  oauthError,
  onToggleNightMode,
  onSuccess,
}: LoginScreenProps) {
  const apiBase = getApiBaseUrl();

  return (
    <div className="bg-dots relative flex min-h-screen items-center justify-center bg-stage p-4 text-t1 sm:p-6">
      <div className="fixed top-4 right-4">
        <button
          type="button"
          onClick={onToggleNightMode}
          className="inline-flex min-h-9 items-center gap-2 rounded-ctrl border border-border-strong bg-card px-3 text-xs font-semibold text-t1 transition-colors hover:bg-sub"
        >
          {nightMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          <span>{nightMode ? 'Claro' : 'Nocturno'}</span>
        </button>
      </div>

      <div className="grid w-full max-w-205 grid-cols-1 overflow-hidden rounded-shell border border-border-strong bg-card shadow-sm md:grid-cols-12">
        {/* Panel fotográfico izquierdo */}
        <div className="relative hidden min-h-120 overflow-hidden bg-t1 md:col-span-5 md:block">
          <img
            src="/images/fnp-login-hero.jpg"
            alt="Operación de patio de contenedores FNP"
            className="h-full w-full object-cover object-center"
          />
        </div>

        {/* Panel de formulario derecho */}
        <div className="flex flex-col justify-center p-6 sm:p-8 md:col-span-7">
          <p className="mb-1 text-xs font-semibold text-muted">Fondo Negro Primero</p>
          <h1 className="mb-5 text-xl font-semibold tracking-tight text-t1">Iniciar sesión</h1>

          <LoginForm onSuccess={onSuccess} />

          <div className="my-5 flex items-center gap-3">
            <hr className="m-0 h-0 flex-1 border-0 border-t border-hairline" />
            <span className="text-[0.6875rem] font-medium text-muted">o continuar con</span>
            <hr className="m-0 h-0 flex-1 border-0 border-t border-hairline" />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <a
              href={`${apiBase}/auth/oauth/google`}
              className="inline-flex h-10 items-center justify-center gap-2.5 rounded-ctrl border border-border-strong bg-canvas px-3 text-xs font-semibold text-t1 transition-colors hover:bg-sub"
            >
              <GoogleIcon />
              <span>Google</span>
            </a>
            <a
              href={`${apiBase}/auth/oauth/microsoft`}
              className="inline-flex h-10 items-center justify-center gap-2.5 rounded-ctrl border border-border-strong bg-canvas px-3 text-xs font-semibold text-t1 transition-colors hover:bg-sub"
            >
              <MicrosoftIcon />
              <span>Microsoft</span>
            </a>
          </div>

          {oauthError && (
            <p
              role="alert"
              className="mt-3 rounded-ctrl border border-red-300 bg-red-50 px-3 py-2 text-[0.6875rem] text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
            >
              {oauthError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
