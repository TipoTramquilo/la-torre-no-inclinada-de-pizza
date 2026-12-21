import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { AuditLogContract } from '@almacen/contracts';
import { apiClient } from '@/shared/http/http-client';
import { ApiProblemError } from '@/shared/http/api-problem-error';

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

  const logsQuery = useQuery({
    queryKey: ['audit-logs', resourceFilter],
    queryFn: ({ signal }) => {
      const qs = resourceFilter === 'ALL' ? '' : `?resourceType=${encodeURIComponent(resourceFilter)}`;
      return apiClient.get<AuditLogContract[]>(`/audit-logs${qs}`, signal);
    },
    enabled: isAuthenticated,
    retry: false,
  });

  const logs = logsQuery.data ?? [];

  return (
    <section className="rounded-card border border-hairline bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-[13px] font-semibold text-t1">
            Historial de Auditoría
          </h2>
          <p className="text-[11px] text-muted">
            Registro de cambios y movimientos del sistema.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'Expediente', 'Container', 'Haulage', 'ServiceSheet', 'Preliquidation'] as const).map(
            (type) => (
              <button
                key={type}
                type="button"
                onClick={() => {
                  setResourceFilter(type);
                }}
                className={`rounded-chip border px-2.5 py-1 text-[11px] font-semibold ${
                  resourceFilter === type
                    ? 'border-t1 bg-act text-t1'
                    : 'border-border-strong bg-card text-t2 hover:bg-sub hover:text-t1'
                }`}
              >
                {RESOURCE_FILTER_LABELS[type] ?? type}
              </button>
            ),
          )}
        </div>
      </div>

      {!isAuthenticated ? (
        <div className="rounded-ctrl bg-sub px-3 py-4 text-center text-xs text-t2">
          Inicia sesión con rol Administración, Gerencia o Directiva para consultar el historial.
        </div>
      ) : logsQuery.isLoading ? (
        <p className="py-4 text-xs text-muted">Cargando historial...</p>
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
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-hairline text-left text-[10px] font-semibold text-muted">
                <th className="px-2.5 py-2">Fecha / Hora</th>
                <th className="px-2.5 py-2">Actor / Rol</th>
                <th className="px-2.5 py-2">Acción</th>
                <th className="px-2.5 py-2">Entidad / Recurso</th>
                <th className="px-2.5 py-2">Resultado</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr
                  key={log.id}
                  className="border-b border-hairline last:border-b-0 hover:bg-sub/40"
                >
                  <td className="px-2.5 py-2.5 text-[11px] tabular-nums text-t2">
                    {new Date(log.occurredAt).toLocaleString('es-VE')}
                  </td>
                  <td className="px-2.5 py-2.5 text-t2">
                    <span className="font-semibold text-t1">{log.actorType}</span>
                    {log.actorRole ? ` · ${log.actorRole}` : ''}
                  </td>
                  <td className="px-2.5 py-2.5 font-semibold text-t1">{log.action}</td>
                  <td className="px-2.5 py-2.5 text-t2">
                    {log.resourceType}
                    {log.resourceId ? (
                      <span className="ml-1 text-[10px] text-muted">({log.resourceId})</span>
                    ) : null}
                  </td>
                  <td className="px-2.5 py-2.5">
                    <span className="inline-flex rounded-chip bg-act px-2 py-0.5 text-[10px] font-semibold text-t1">
                      {log.outcome}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
