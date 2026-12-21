import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ApiProblemError } from './api-problem-error';
import { apiClient, getApiBaseUrl } from './http-client';

const RESOURCE_TO_QUERY_KEYS: Record<string, readonly string[]> = {
  Expediente: ['expedientes', 'overview'],
  Container: ['containers', 'overview'],
  Haulage: ['haulages', 'overview'],
  ServiceSheet: ['yard-services'],
  YardServiceCatalog: ['yard-services'],
  SealingAct: ['yard-services', 'containers', 'overview'],
  Preliquidation: ['preliquidations', 'overview'],
  Positioning: ['customs-channel'],
  Warehouse: ['warehouses'],
};

const RECONNECT_DELAY_MS = 5_000;

/**
 * Suscripción SSE (RNF-01) para reflejar cambios en tiempo real entre patio y oficina
 * invalidando únicamente las query keys afectadas en TanStack Query.
 */
export function useRealtimeSync(enabled: boolean): void {
  const qc = useQueryClient();

  useEffect(() => {
    if (!enabled || typeof EventSource === 'undefined') return undefined;

    let cancelled = false;
    let source: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    const baseUrl = getApiBaseUrl();

    const onDomainEvent = (event: MessageEvent<string>) => {
      try {
        const parsed = JSON.parse(event.data) as { resourceType?: string };
        const keys = parsed.resourceType ? RESOURCE_TO_QUERY_KEYS[parsed.resourceType] : undefined;
        if (keys) {
          for (const key of keys) {
            void qc.invalidateQueries({ queryKey: [key] });
          }
        }
        void qc.invalidateQueries({ queryKey: ['audit-logs'] });
      } catch {
        // Ignorar payloads mal formados
      }
    };

    const connect = async (): Promise<void> => {
      try {
        const { ticket } = await apiClient.post<{ ticket: string }>('/auth/sse-ticket', {});
        if (cancelled) return;

        const onError = () => {
          source?.removeEventListener('domain-event', onDomainEvent as EventListener);
          source?.close();
          source = null;
          if (!cancelled) {
            reconnectTimer = setTimeout(() => {
              void connect();
            }, RECONNECT_DELAY_MS);
          }
        };

        source = new EventSource(`${baseUrl}/events/stream?ticket=${encodeURIComponent(ticket)}`, {
          withCredentials: true,
        });
        source.addEventListener('domain-event', onDomainEvent as EventListener);
        source.addEventListener('error', onError, { once: true });
      } catch (err: unknown) {
        if (err instanceof ApiProblemError && (err.status === 401 || err.status === 403)) {
          cancelled = true;
          return;
        }
        if (!cancelled) {
          reconnectTimer = setTimeout(() => {
            void connect();
          }, RECONNECT_DELAY_MS);
        }
      }
    };

    void connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (source) {
        source.removeEventListener('domain-event', onDomainEvent as EventListener);
        source.close();
      }
    };
  }, [enabled, qc]);
}
