import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';

const RESOURCE_TO_QUERY_KEYS: Record<string, readonly string[]> = {
  Expediente: ['expedientes'],
  Container: ['containers'],
  Haulage: ['haulages'],
  ServiceSheet: ['yard-services'],
  SealingAct: ['yard-services', 'containers'],
  Preliquidation: ['preliquidations'],
  Positioning: ['customs-channel'],
  Warehouse: ['warehouses'],
};

/**
 * Suscripción SSE (RNF-01) para reflejar cambios en tiempo real entre patio y oficina
 * invalidando únicamente las query keys afectadas en TanStack Query.
 */
export function useRealtimeSync(enabled: boolean): void {
  const qc = useQueryClient();

  useEffect(() => {
    if (!enabled || typeof EventSource === 'undefined') return undefined;

    const rawBase: string = import.meta.env.VITE_API_BASE_URL ?? '/api';
    const baseUrl = rawBase.replace(/\/+$/, '');
    const source = new EventSource(`${baseUrl}/events/stream`, { withCredentials: true });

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

    source.addEventListener('domain-event', onDomainEvent as EventListener);
    return () => {
      source.removeEventListener('domain-event', onDomainEvent as EventListener);
      source.close();
    };
  }, [enabled, qc]);
}
