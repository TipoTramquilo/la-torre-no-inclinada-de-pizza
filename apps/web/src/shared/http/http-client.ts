import { isProblemDetails } from '@almacen/contracts';
import type { IProblemDetails } from '@almacen/contracts';
import { ApiProblemError } from './api-problem-error';

export interface HttpRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

export interface HttpClientConfig {
  baseUrl?: string;
  getAccessToken?: () => string | null;
  onUnauthorized?: () => void;
  fetchImpl?: typeof fetch;
}

export class HttpClient {
  private readonly baseUrl: string;
  private readonly getAccessToken?: () => string | null;
  private readonly onUnauthorized?: () => void;
  private readonly fetchImpl: typeof fetch;

  public constructor(config: HttpClientConfig = {}) {
    this.baseUrl = (config.baseUrl ?? '/api').replace(/\/+$/, '');
    this.getAccessToken = config.getAccessToken;
    this.onUnauthorized = config.onUnauthorized;
    this.fetchImpl = config.fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  public async request<TResponse>(
    path: string,
    options: HttpRequestOptions = {},
  ): Promise<TResponse> {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const url = `${this.baseUrl}${normalizedPath}`;

    const headers: Record<string, string> = {
      Accept: 'application/json, application/problem+json',
      ...options.headers,
    };

    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    if (options.idempotencyKey) {
      headers['Idempotency-Key'] = options.idempotencyKey;
    }

    const accessToken = this.getAccessToken?.();
    if (accessToken && !headers.Authorization) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    const response = await this.fetchImpl(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      credentials: 'include',
      signal: options.signal,
    });

    if (!response.ok) {
      const problem = await this.parseProblem(response, normalizedPath);
      if (problem.status === 401 && normalizedPath !== '/auth/me' && this.onUnauthorized) {
        this.onUnauthorized();
      }
      throw new ApiProblemError(problem);
    }

    if (response.status === 204) {
      return undefined as TResponse;
    }

    return (await response.json()) as TResponse;
  }

  public get<TResponse>(path: string, signal?: AbortSignal): Promise<TResponse> {
    return this.request<TResponse>(path, { method: 'GET', signal });
  }

  public post<TResponse>(
    path: string,
    body: unknown,
    options?: Pick<HttpRequestOptions, 'idempotencyKey' | 'headers' | 'signal'>,
  ): Promise<TResponse> {
    return this.request<TResponse>(path, { method: 'POST', body, ...options });
  }

  public patch<TResponse>(
    path: string,
    body: unknown,
    options?: Pick<HttpRequestOptions, 'idempotencyKey' | 'headers' | 'signal'>,
  ): Promise<TResponse> {
    return this.request<TResponse>(path, { method: 'PATCH', body, ...options });
  }

  private async parseProblem(
    response: Response,
    fallbackInstance: string,
  ): Promise<IProblemDetails> {
    try {
      const raw: unknown = await response.json();
      if (isProblemDetails(raw)) {
        return raw;
      }
    } catch {
      // Fallback cuando el servidor no responde JSON válido
    }

    return {
      type: 'about:blank',
      title: response.statusText || 'HTTP Error',
      status: response.status,
      detail: 'Error inesperado al procesar la respuesta del servidor.',
      instance: fallbackInstance,
    };
  }
}

const AUTH_TOKEN_KEY = 'almacen_access_token';
let inMemoryAccessToken: string | null = null;

export function getStoredAccessToken(): string | null {
  if (inMemoryAccessToken) return inMemoryAccessToken;
  try {
    const stored = globalThis.sessionStorage?.getItem(AUTH_TOKEN_KEY) ?? null;
    inMemoryAccessToken = stored;
    return stored;
  } catch {
    return null;
  }
}

export function setStoredAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
  try {
    globalThis.localStorage?.removeItem(AUTH_TOKEN_KEY);
    if (token) {
      globalThis.sessionStorage?.setItem(AUTH_TOKEN_KEY, token);
    } else {
      globalThis.sessionStorage?.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // Entornos sin storage
  }
}

const RAW_API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '/api';

export function getApiBaseUrl(): string {
  return RAW_API_BASE_URL.replace(/\/+$/, '');
}

const unauthorizedListeners = new Set<() => void>();

export function subscribeUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export const apiClient = new HttpClient({
  baseUrl: getApiBaseUrl(),
  getAccessToken: getStoredAccessToken,
  onUnauthorized: () => {
    const hadToken = Boolean(getStoredAccessToken());
    setStoredAccessToken(null);
    if (hadToken) {
      for (const listener of unauthorizedListeners) {
        listener();
      }
    }
  },
});
