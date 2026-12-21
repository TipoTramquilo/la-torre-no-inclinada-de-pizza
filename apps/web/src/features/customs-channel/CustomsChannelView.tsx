import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, MapPin, SearchX, TrafficCone } from 'lucide-react';
import type {
  PositioningBatchContract,
  PositioningBatchesPageContract,
  PositioningBatchesPageSummaryContract,
} from '@almacen/contracts';
import { apiClient } from '@/shared/http/http-client';
import { KpiStrip } from '@/shared/ui/KpiStrip';
import { TableSkeleton } from '@/shared/ui/Skeleton';
import { ApiProblemError } from '@/shared/http/api-problem-error';
import { formatInt } from '@/shared/format/number';

const PAGE_SIZE = 20;

export function CustomsChannelView({ isAuthenticated }: { isAuthenticated: boolean }) {
  const qc = useQueryClient();
  const [scheduledFor, setScheduledFor] = useState(() => new Date().toISOString().slice(0, 10));
  const [rawSiglas, setRawSiglas] = useState('');
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const [cachedSummary, setCachedSummary] = useState<
    PositioningBatchesPageSummaryContract | undefined
  >(undefined);
  const currentCursor = cursorStack.at(-1);

  const batchesQuery = useQuery({
    queryKey: ['customs-channel', 'positioning', currentCursor ?? 'first'],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      params.set('limit', String(PAGE_SIZE));
      if (currentCursor) params.set('cursor', currentCursor);
      return apiClient.get<PositioningBatchesPageContract>(
        `/customs-channel/positioning?${params.toString()}`,
        signal,
      );
    },
    placeholderData: keepPreviousData,
    enabled: isAuthenticated,
    retry: false,
  });

  useEffect(() => {
    if (batchesQuery.data?.summary) {
      setCachedSummary(batchesQuery.data.summary);
    }
  }, [batchesQuery.data?.summary]);

  const createBatchMutation = useMutation({
    mutationFn: (payload: { scheduledFor: string; siglasList: string[] }) =>
      apiClient.post<PositioningBatchContract>('/customs-channel/positioning', {
        scheduledFor: payload.scheduledFor,
        sourceFileName: 'lista-seniat-manual.txt',
        siglasList: payload.siglasList,
      }),
    onSuccess: () => {
      setCursorStack([]);
      void qc.invalidateQueries({ queryKey: ['customs-channel', 'positioning'] });
      setRawSiglas('');
    },
  });

  const page = batchesQuery.data;
  const batches = page?.items ?? [];
  const summary = page?.summary ?? cachedSummary;
  const totalBatches = summary?.totalBatches ?? batches.length;
  const totalMatched = summary?.totalMatched ?? 0;
  const totalNotInYard = summary?.totalNotInYard ?? 0;
  const pageNumber = cursorStack.length + 1;
  const rangeStart = batches.length === 0 ? 0 : cursorStack.length * PAGE_SIZE + 1;
  const rangeEnd = cursorStack.length * PAGE_SIZE + batches.length;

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
      <KpiStrip
        items={[
          {
            id: 'batches',
            label: 'Lotes de Posicionamiento',
            icon: TrafficCone,
            value: formatInt(totalBatches),
            caption: 'Cruces diarios SENIAT',
            loading: batchesQuery.isLoading && !summary,
          },
          {
            id: 'matched',
            label: 'Ubicados en Patio',
            icon: MapPin,
            value: formatInt(totalMatched),
            caption: 'Listos para lista de trabajo',
            loading: batchesQuery.isLoading && !summary,
          },
          {
            id: 'not-in-yard',
            label: 'No Encontrados en Patio',
            icon: SearchX,
            value: formatInt(totalNotInYard),
            caption: 'Pendientes por arribo o verificación',
            loading: batchesQuery.isLoading && !summary,
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-3">
        <section className="rounded-card border border-hairline bg-card p-4">
          <h2 className="mb-2 text-[0.8125rem] font-semibold text-t1">Cruce Lista Diaria SENIAT</h2>
          <p className="mb-3 text-[0.6875rem] text-muted">
            Pega las siglas de contenedores del listado SENIAT (una por línea o separadas por coma).
          </p>

          <div className="flex flex-col gap-2.5">
            <div>
              <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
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
              <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                Siglas SENIAT
              </label>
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
              <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-[0.6875rem] text-t1">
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
          <h2 className="mb-3 text-[0.8125rem] font-semibold text-t1">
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
                  <tr className="border-b border-hairline text-left text-[0.625rem] font-semibold text-muted">
                    <th className="w-[22%] py-2.5 pr-3 pl-1">Fecha Programada</th>
                    <th className="w-[33%] px-3 py-2.5">Origen</th>
                    <th className="w-[15%] px-3 py-2.5 text-right">Solicitados</th>
                    <th className="w-[15%] px-3 py-2.5 text-right">En Patio</th>
                    <th className="w-[15%] py-2.5 pr-1 pl-3 text-right">No Ubicados</th>
                  </tr>
                </thead>
                <tbody>
                  {batches.map((b) => (
                    <tr
                      key={b.id}
                      className="border-b border-hairline last:border-b-0 hover:bg-sub/40"
                    >
                      <td className="py-3 pr-3 pl-1 font-semibold tabular-nums text-t1">
                        {b.scheduledFor}
                      </td>
                      <td className="px-3 py-3 text-t2">{b.sourceFileName ?? 'Carga directa'}</td>
                      <td className="px-3 py-3 text-right tabular-nums text-t1">
                        {formatInt(b.totalRequested)}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums text-t1">
                        {formatInt(b.matchedInYard)}
                      </td>
                      <td className="py-3 pr-1 pl-3 text-right tabular-nums text-t2">
                        {formatInt(b.notInYard)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {isAuthenticated && batches.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-[0.6875rem] text-muted">
              <span className="tabular-nums">
                Mostrando <strong className="text-t1">{rangeStart}</strong>–
                <strong className="text-t1">{rangeEnd}</strong> de{' '}
                <strong className="text-t1">{formatInt(totalBatches)}</strong> · Página{' '}
                <strong className="text-t1">{pageNumber}</strong>
                {batchesQuery.isFetching ? ' · Actualizando...' : ''}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={cursorStack.length === 0 || batchesQuery.isFetching}
                  onClick={() => {
                    setCursorStack((prev) => prev.slice(0, -1));
                  }}
                  className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 hover:bg-sub disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Anterior</span>
                </button>
                <button
                  type="button"
                  disabled={!page?.hasMore || !page.nextCursor || batchesQuery.isFetching}
                  onClick={() => {
                    if (page?.nextCursor) {
                      setCursorStack((prev) => [...prev, page.nextCursor as string]);
                    }
                  }}
                  className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 hover:bg-sub disabled:opacity-40"
                >
                  <span>Siguiente</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
