import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PositioningBatchContract } from '@almacen/contracts';
import { apiClient } from '@/shared/http/http-client';
import { TableSkeleton } from '@/shared/ui/Skeleton';
import { ApiProblemError } from '@/shared/http/api-problem-error';
import { formatInt } from '@/shared/format/number';

export function CustomsChannelView({ isAuthenticated }: { isAuthenticated: boolean }) {
  const qc = useQueryClient();
  const [scheduledFor, setScheduledFor] = useState(() => new Date().toISOString().slice(0, 10));
  const [rawSiglas, setRawSiglas] = useState('');

  const batchesQuery = useQuery({
    queryKey: ['customs-channel', 'positioning'],
    queryFn: ({ signal }) =>
      apiClient.get<PositioningBatchContract[]>('/customs-channel/positioning', signal),
    enabled: isAuthenticated,
    retry: false,
  });

  const createBatchMutation = useMutation({
    mutationFn: (payload: { scheduledFor: string; siglasList: string[] }) =>
      apiClient.post<PositioningBatchContract>('/customs-channel/positioning', {
        scheduledFor: payload.scheduledFor,
        sourceFileName: 'lista-seniat-manual.txt',
        siglasList: payload.siglasList,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['customs-channel', 'positioning'] });
      setRawSiglas('');
    },
  });

  const batches = batchesQuery.data ?? [];
  const totalMatched = batches.reduce((acc, b) => acc + b.matchedInYard, 0);
  const totalNotInYard = batches.reduce((acc, b) => acc + b.notInYard, 0);

  const handleCrossList = () => {
    const siglasList = rawSiglas
      .split(/[\s,;]+/)
      .map((s) => s.trim().toUpperCase())
      .filter((s) => s.length >= 4);
    if (siglasList.length === 0) return;
    createBatchMutation.mutate({ scheduledFor, siglasList });
  };

  return (
    <div className="flex flex-col gap-2.5">
      <section className="grid grid-cols-1 rounded-card border border-hairline bg-card sm:grid-cols-3">
        <div className="flex min-h-26 flex-col justify-between p-4">
          <span className="text-[11px] text-muted">Lotes de Posicionamiento</span>
          <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
            {formatInt(batches.length)}
          </strong>
          <span className="text-[10.5px] text-t3">Cruces diarios SENIAT</span>
        </div>
        <div className="flex min-h-26 flex-col justify-between border-t border-hairline p-4 sm:border-t-0 sm:border-l">
          <span className="text-[11px] text-muted">Ubicados en Patio</span>
          <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
            {formatInt(totalMatched)}
          </strong>
          <span className="text-[10.5px] text-t3">Listos para lista de trabajo</span>
        </div>
        <div className="flex min-h-26 flex-col justify-between border-t border-hairline p-4 sm:border-t-0 sm:border-l">
          <span className="text-[11px] text-muted">No Encontrados en Patio</span>
          <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
            {formatInt(totalNotInYard)}
          </strong>
          <span className="text-[10.5px] text-t3">Pendientes por arribo o verificación</span>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-3">
        <section className="rounded-card border border-hairline bg-card p-4">
          <h2 className="mb-2 text-[13px] font-semibold text-t1">Cruce Lista Diaria SENIAT</h2>
          <p className="mb-3 text-[11px] text-muted">
            Pega las siglas de contenedores del listado SENIAT (una por línea o separadas por coma).
          </p>

          <div className="flex flex-col gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-t2">
                Fecha de posicionamiento
              </label>
              <input
                type="date"
                value={scheduledFor}
                onChange={(e) => {
                  setScheduledFor(e.target.value);
                }}
                className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-t2">Siglas SENIAT</label>
              <textarea
                rows={5}
                value={rawSiglas}
                onChange={(e) => {
                  setRawSiglas(e.target.value);
                }}
                placeholder={'MSKU1234567\nCMAU7654321'}
                className="w-full rounded-ctrl border border-border-strong bg-canvas p-2.5 text-xs text-t1 placeholder:text-t3"
              />
            </div>

            {createBatchMutation.isError && (
              <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-[11px] text-t1">
                {createBatchMutation.error instanceof ApiProblemError
                  ? createBatchMutation.error.detail
                  : 'No se pudo procesar la lista de posicionamiento.'}
              </div>
            )}

            <button
              type="button"
              disabled={!isAuthenticated || createBatchMutation.isPending || !rawSiglas.trim()}
              onClick={handleCrossList}
              className="h-9 rounded-ctrl border border-t1 bg-t1 px-4 text-xs font-semibold text-card hover:opacity-90 disabled:opacity-50"
            >
              {createBatchMutation.isPending ? 'Cruzando...' : 'Cruzar contra Inventario en Patio'}
            </button>
          </div>
        </section>

        <section className="rounded-card border border-hairline bg-card p-4 lg:col-span-2">
          <h2 className="mb-3 text-[13px] font-semibold text-t1">
            Historial de Lotes de Posicionamiento
          </h2>

          {!isAuthenticated ? (
            <div className="rounded-ctrl bg-sub px-3 py-4 text-center text-xs text-t2">
              Inicia sesión en el Panel General para consultar lotes de posicionamiento.
            </div>
          ) : batchesQuery.isLoading ? (
            <TableSkeleton rows={5} columns={5} />
          ) : batches.length === 0 ? (
            <div className="rounded-ctrl bg-sub px-3 py-6 text-center text-xs text-t2">
              Aún no se han ejecutado cruces de posicionamiento SENIAT.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-hairline text-left text-[10px] font-semibold text-muted">
                    <th className="px-2.5 py-2">Fecha Programada</th>
                    <th className="px-2.5 py-2">Origen</th>
                    <th className="px-2.5 py-2 text-right">Solicitados</th>
                    <th className="px-2.5 py-2 text-right">En Patio</th>
                    <th className="px-2.5 py-2 text-right">No Ubicados</th>
                  </tr>
                </thead>
                <tbody>
                  {batches.map((b) => (
                    <tr
                      key={b.id}
                      className="border-b border-hairline last:border-b-0 hover:bg-sub/40"
                    >
                      <td className="px-2.5 py-3 font-semibold text-t1">{b.scheduledFor}</td>
                      <td className="px-2.5 py-3 text-t2">{b.sourceFileName ?? 'Carga directa'}</td>
                      <td className="px-2.5 py-3 text-right tabular-nums text-t1">
                        {formatInt(b.totalRequested)}
                      </td>
                      <td className="px-2.5 py-3 text-right font-semibold tabular-nums text-t1">
                        {formatInt(b.matchedInYard)}
                      </td>
                      <td className="px-2.5 py-3 text-right tabular-nums text-t2">
                        {formatInt(b.notInYard)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
