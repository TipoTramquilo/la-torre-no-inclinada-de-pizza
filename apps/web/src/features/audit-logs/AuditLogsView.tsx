import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { AuditLogsPageContract } from '@almacen/contracts';
import { apiClient } from '@/shared/http/http-client';
import { TableSkeleton } from '@/shared/ui/Skeleton';
import { ApiProblemError } from '@/shared/http/api-problem-error';

const PAGE_SIZE = 10;

const RESOURCE_FILTER_LABELS: Record<string, string> = {
  ALL: 'Todos',
  Expediente: 'Expedientes',
  Container: 'Contenedores',
  Haulage: 'Acarreos',
  ServiceSheet: 'Hojas de Servicio',
  Preliquidation: 'Preliquidaciones',
};

export function AuditLogsView({ isAuthenticated }: { isAuthenticated: boolean }) {
  const [resourceFilter, setResourceFilter] = useState('ALL');
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const currentCursor = cursorStack.at(-1);

  const logsQuery = useQuery({
    queryKey: ['audit-logs', resourceFilter, currentCursor ?? 'first'],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      params.set('limit', String(PAGE_SIZE));
      if (resourceFilter !== 'ALL') params.set('resourceType', resourceFilter);
      if (currentCursor) params.set('cursor', currentCursor);
      return apiClient.get<AuditLogsPageContract>(`/audit-logs?${params.toString()}`, signal);
    },
    placeholderData: keepPreviousData,
    enabled: isAuthenticated,
    retry: false,
  });

  const page = logsQuery.data;
  const logs = page?.items ?? [];
  const pageNumber = cursorStack.length + 1;
  const rangeStart = logs.length === 0 ? 0 : cursorStack.length * PAGE_SIZE + 1;
  const rangeEnd = cursorStack.length * PAGE_SIZE + logs.length;

  return (
    <section className="surface-card rounded-card border border-hairline bg-card px-5 py-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-[0.8125rem] font-semibold text-t1">Historial de Auditoría</h2>
          <p className="text-[0.6875rem] text-muted">
            Registro de cambios y movimientos del sistema.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            ['ALL', 'Expediente', 'Container', 'Haulage', 'ServiceSheet', 'Preliquidation'] as const
          ).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => {
                setResourceFilter(type);
                setCursorStack([]);
              }}
              className={`inline-flex h-8 items-center rounded-ctrl border px-2.5 text-[0.6875rem] transition-colors ${
                resourceFilter === type
                  ? 'border-border-strong bg-sub font-semibold text-t1'
                  : 'border-hairline bg-card font-medium text-t2 hover:border-border-strong hover:bg-sub/60 hover:text-t1'
              }`}
            >
              {RESOURCE_FILTER_LABELS[type] ?? type}
            </button>
          ))}
        </div>
      </div>

      {!isAuthenticated ? (
        <div className="rounded-ctrl bg-sub px-3 py-4 text-center text-xs text-t2">
          Inicia sesión con rol Administración, Gerencia o Directiva para consultar el historial.
        </div>
      ) : logsQuery.isLoading ? (
        <TableSkeleton rows={6} columns={5} />
      ) : logsQuery.isError ? (
        <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-xs text-t1">
          {logsQuery.error instanceof ApiProblemError
            ? logsQuery.error.detail
            : 'No fue posible consultar la bitácora de auditoría.'}
        </div>
      ) : logs.length === 0 ? (
        <div className="rounded-ctrl bg-sub px-3 py-6 text-center text-xs text-t2">
          Aún no hay eventos registrados con el filtro seleccionado.
        </div>
      ) : (
        <div className="-mx-5 overflow-x-auto">
          <table className="table-bleed w-full text-xs">
            <thead>
              <tr className="text-left text-[0.625rem] font-semibold text-muted">
                <th className="py-2.5 pr-3 pl-5">Fecha / Hora</th>
                <th className="px-3 py-2.5">Actor / Rol</th>
                <th className="px-3 py-2.5">Acción</th>
                <th className="px-3 py-2.5">Entidad / Recurso</th>
                <th className="py-2.5 pr-5 pl-3 text-right">Resultado</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id} className="transition-colors hover:bg-sub/40">
                  <td className="py-3 pr-3 pl-5 whitespace-nowrap text-[0.6875rem] tabular-nums text-t2">
                    {new Date(log.occurredAt).toLocaleString('es-VE')}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-t2">
                    <span className="font-semibold text-t1">{log.actorType}</span>
                    {log.actorRole ? ` · ${log.actorRole}` : ''}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap font-semibold text-t1">
                    {log.action}
                  </td>
                  <td className="px-3 py-3 text-t2">
                    <span>{log.resourceType}</span>
                    {log.resourceId ? (
                      <span className="ml-1.5 font-mono text-[0.65625rem] text-muted">
                        ({log.resourceId})
                      </span>
                    ) : null}
                  </td>
                  <td className="py-3 pr-5 pl-3 text-right whitespace-nowrap">
                    <span className="inline-flex rounded-chip bg-act px-2 py-0.5 text-[0.65625rem] font-semibold text-t1">
                      {log.outcome}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {isAuthenticated && logs.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-[0.6875rem] text-muted">
          <span className="tabular-nums">
            Mostrando <strong className="text-t1">{rangeStart}</strong> a{' '}
            <strong className="text-t1">{rangeEnd}</strong> · Página{' '}
            <strong className="text-t1">{pageNumber}</strong>
            {logsQuery.isFetching ? ' · Actualizando…' : ''}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={cursorStack.length === 0 || logsQuery.isFetching}
              onClick={() => {
                setCursorStack((prev) => prev.slice(0, -1));
              }}
              className="inline-flex h-8 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 transition-colors hover:bg-sub disabled:opacity-45"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Anterior</span>
            </button>
            <button
              type="button"
              disabled={!page?.hasMore || !page.nextCursor || logsQuery.isFetching}
              onClick={() => {
                if (page?.nextCursor) {
                  setCursorStack((prev) => [...prev, page.nextCursor as string]);
                }
              }}
              className="inline-flex h-8 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 transition-colors hover:bg-sub disabled:opacity-45"
            >
              <span>Siguiente</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
