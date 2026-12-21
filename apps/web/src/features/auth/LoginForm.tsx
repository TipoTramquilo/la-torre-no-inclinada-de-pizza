import { useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import type { LoginResponseContract } from '@almacen/contracts';
import { apiClient, setStoredAccessToken } from '@/shared/http/http-client';
import { ApiProblemError } from '@/shared/http/api-problem-error';

const stripWhitespace = (value: string) => value.replaceAll(/\s+/g, '');

const loginFormSchema = z.object({
  email: z
    .string()
    .transform(stripWhitespace)
    .pipe(z.email('Ingresa un correo electrónico válido.')),
  password: z.string().transform(stripWhitespace).pipe(z.string().min(1, 'Ingresa tu contraseña.')),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

interface LoginFormProps {
  onSuccess: (response: LoginResponseContract) => void;
}

export function LoginForm({ onSuccess }: LoginFormProps) {
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: '', password: '' },
  });

  const loginMutation = useMutation({
    mutationFn: (values: LoginFormValues) =>
      apiClient.post<LoginResponseContract>('/auth/login', values),
    onSuccess: (data) => {
      setStoredAccessToken(data.accessToken);
      onSuccess(data);
    },
    onError: (error) => {
      if (error instanceof ApiProblemError && error.status === 422) {
        for (const param of error.invalidParams) {
          if (param.name === 'email' || param.name === 'password') {
            setError(param.name, { message: param.reason });
          }
        }
      }
    },
  });

  const onSubmit = handleSubmit((values) => {
    loginMutation.mutate({
      email: stripWhitespace(values.email),
      password: stripWhitespace(values.password),
    });
  });

  const registerWithoutWhitespace = (name: keyof LoginFormValues) => {
    const field = register(name);
    return {
      ...field,
      onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === ' ' || event.code === 'Space') {
          event.preventDefault();
        }
      },
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        const sanitized = stripWhitespace(event.target.value);
        if (sanitized !== event.target.value) {
          event.target.value = sanitized;
        }
        return field.onChange(event);
      },
    };
  };

  return (
    <form
      onSubmit={(event) => {
        void onSubmit(event);
      }}
      className="flex flex-col gap-3.5"
      noValidate
    >
      <div>
        <label
          htmlFor="login-email"
          className="mb-1.5 block text-[0.6875rem] font-semibold text-t2"
        >
          Correo electrónico
        </label>
        <div className="relative">
          <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-t3" />
          <input
            id="login-email"
            type="email"
            autoComplete="username"
            placeholder="nombre@empresa.com"
            {...registerWithoutWhitespace('email')}
            className="h-10 w-full rounded-ctrl border border-border-strong bg-canvas pr-3 pl-9.5 text-xs text-t1 placeholder:text-t3 transition-colors focus:border-t1 focus:bg-card"
          />
        </div>
        {errors.email && (
          <p className="mt-1 text-[0.6875rem] text-red-700 dark:text-red-400">
            {errors.email.message}
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor="login-password"
          className="mb-1.5 block text-[0.6875rem] font-semibold text-t2"
        >
          Contraseña
        </label>
        <div className="relative">
          <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-t3" />
          <input
            id="login-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="••••••••"
            {...registerWithoutWhitespace('password')}
            className="h-10 w-full rounded-ctrl border border-border-strong bg-canvas pr-10 pl-9.5 text-xs text-t1 placeholder:text-t3 transition-colors focus:border-t1 focus:bg-card"
          />
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              setShowPassword((prev) => !prev);
            }}
            aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-ctrl p-1.5 text-t3 transition-colors hover:bg-sub hover:text-t1"
          >
            {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        </div>
        {errors.password && (
          <p className="mt-1 text-[0.6875rem] text-red-700 dark:text-red-400">
            {errors.password.message}
          </p>
        )}
      </div>

      {loginMutation.isError && (
        <div
          role="alert"
          className="rounded-ctrl border border-red-300 bg-red-50 px-3 py-2 text-[0.6875rem] text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
        >
          {loginMutation.error instanceof ApiProblemError
            ? loginMutation.error.detail
            : 'No fue posible conectar con el servidor.'}
        </div>
      )}

      <button
        type="submit"
        disabled={loginMutation.isPending}
        className="mt-1 inline-flex h-10 items-center justify-center rounded-ctrl border border-t1 bg-t1 px-4 text-xs font-semibold text-card transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {loginMutation.isPending ? 'Verificando...' : 'Iniciar sesión'}
      </button>
    </form>
  );
}
