import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import {
  HAULAGE_STATUSES,
  type CarrierType,
  type HaulageContract,
  type HaulageMilestone,
  type HaulagesPageContract,
  type HaulagesPageSummaryContract,
  type HaulageStatus,
} from '@almacen/contracts';
import { apiClient } from '@/shared/http/http-client';
import { KpiValueSkeleton, TableSkeleton } from '@/shared/ui/Skeleton';
import { ApiProblemError } from '@/shared/http/api-problem-error';
import { formatInt, formatMoney } from '@/shared/format/number';

const PAGE_SIZE = 20;

const HAULAGE_STATUS_LABELS: Record<HaulageStatus, string> = {
  SCHEDULED: 'Programado',
  DEPARTED: '1. Salida',
  LOADED: '2. Carga',
  RETURNING: '3. Regreso',
  ARRIVED_AT_YARD: '4. En Patio',
};

const STAGES: ReadonlyArray<{
  key: HaulageMilestone;
  label: string;
  field: keyof HaulageContract;
}> = [
  { key: 'DEPARTED', label: '1. Salida', field: 'departedAt' },
  { key: 'LOADED', label: '2. Carga', field: 'loadedAt' },
  { key: 'RETURNING', label: '3. Regreso', field: 'returningAt' },
  { key: 'ARRIVED_AT_YARD', label: '4. En Patio', field: 'arrivedAtYardAt' },
];

const NEXT_STAGE: Record<HaulageStatus, HaulageMilestone | null> = {
  SCHEDULED: 'DEPARTED',
  DEPARTED: 'LOADED',
  LOADED: 'RETURNING',
  RETURNING: 'ARRIVED_AT_YARD',
  ARRIVED_AT_YARD: null,
};

function formatHour(iso: string | null): string {
  if (!iso) return 'Pendiente';
  return new Date(iso).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
}

export function HaulagesView({ isAuthenticated }: { isAuthenticated: boolean }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [carrierFilter, setCarrierFilter] = useState<CarrierType | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<HaulageStatus | 'ALL'>('ALL');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const [cachedSummary, setCachedSummary] = useState<HaulagesPageSummaryContract | undefined>(
    undefined,
  );
  const currentCursor = cursorStack.at(-1);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setCursorStack([]);
    }, 300);
    return () => {
      window.clearTimeout(id);
    };
  }, [search]);

  const haulagesQuery = useQuery({
    queryKey: [
      'haulages',
      carrierFilter,
      statusFilter,
      sortOrder,
      debouncedSearch,
      currentCursor ?? 'first',
    ],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      params.set('limit', String(PAGE_SIZE));
      params.set('sortOrder', sortOrder);
      if (carrierFilter !== 'ALL') params.set('carrierType', carrierFilter);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (currentCursor) params.set('cursor', currentCursor);
      return apiClient.get<HaulagesPageContract>(`/haulages?${params.toString()}`, signal);
    },
    placeholderData: keepPreviousData,
    enabled: isAuthenticated,
    retry: false,
  });

  useEffect(() => {
    if (haulagesQuery.data?.summary) {
      setCachedSummary(haulagesQuery.data.summary);
    }
  }, [haulagesQuery.data?.summary]);

  const advanceMutation = useMutation({
    mutationFn: (payload: { haulageId: string; milestone: HaulageMilestone }) =>
      apiClient.request<HaulageContract>(`/haulages/${payload.haulageId}/milestone`, {
        method: 'PATCH',
        body: { milestone: payload.milestone },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['haulages'] });
    },
  });

  const page = haulagesQuery.data;
  const items = page?.items ?? [];
  const summary = page?.summary ?? cachedSummary;
  const activeCount = summary?.active ?? 0;
  const ownCount = summary?.own ?? 0;
  const thirdPartyCount = summary?.thirdParty ?? 0;
  const thirdPartyUsd = summary?.thirdPartyUsd ?? 0;
  const totalCount = summary?.total ?? items.length;
  const pageNumber = cursorStack.length + 1;
  const rangeStart = items.length === 0 ? 0 : cursorStack.length * PAGE_SIZE + 1;
  const rangeEnd = cursorStack.length * PAGE_SIZE + items.length;

  return (
    <div className="flex flex-col gap-2.5">
      {/* KPI Strip */}
      <section className="grid grid-cols-1 rounded-card border border-hairline bg-card sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex min-h-26 flex-col justify-between p-4">
          <span className="text-[11px] text-muted">Acarreos en Curso</span>
          {haulagesQuery.isLoading && !summary ? (
            <KpiValueSkeleton />
          ) : (
            <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
              {formatInt(activeCount)}
            </strong>
          )}
          <span className="text-[10.5px] text-t3">Seguimiento por hitos</span>
        </div>
        <div className="flex min-h-26 flex-col justify-between border-t border-hairline p-4 sm:border-t-0 sm:border-l">
          <span className="text-[11px] text-muted">Flota Propia</span>
          {haulagesQuery.isLoading && !summary ? (
            <KpiValueSkeleton />
          ) : (
            <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
              {formatInt(ownCount)}
            </strong>
          )}
          <span className="text-[10.5px] text-t3">Gandolas internas AGD</span>
        </div>
        <div className="flex min-h-26 flex-col justify-between border-t border-hairline p-4 lg:border-t-0 lg:border-l">
          <span className="text-[11px] text-muted">Transportistas Terceros</span>
          {haulagesQuery.isLoading && !summary ? (
            <KpiValueSkeleton />
          ) : (
            <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
              {formatInt(thirdPartyCount)}
            </strong>
          )}
          <span className="text-[10.5px] text-t3">Viajes registrados</span>
        </div>
        <div className="flex min-h-26 flex-col justify-between border-t border-hairline p-4 sm:border-l lg:border-t-0">
          <span className="text-[11px] text-muted">Corte Terceros (USD)</span>
          {haulagesQuery.isLoading && !summary ? (
            <KpiValueSkeleton />
          ) : (
            <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
              {formatMoney(thirdPartyUsd, 'USD', { decimals: 0 })}
            </strong>
          )}
          <span className="text-[10.5px] text-t3">Corte semanal de transportistas</span>
        </div>
      </section>

      {/* Stepper de 4 hitos estilo prototipo-almacen-logistico.html (.truck-row / .stages) */}
      <section className="rounded-card border border-hairline bg-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                }}
                placeholder="Buscar siglas, placa, chofer o transportista..."
                className="h-8 min-w-65 rounded-ctrl border border-border-strong bg-canvas pr-3 pl-8 text-xs text-t1 placeholder:text-t3 focus:border-t1 focus:outline-none"
              />
            </div>

            {(['ALL', 'OWN', 'THIRD_PARTY'] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => {
                  setCarrierFilter(type);
                  setCursorStack([]);
                }}
                className={`rounded-chip border px-3 py-1.5 text-[11px] font-semibold ${
                  carrierFilter === type
                    ? 'border-t1 bg-act text-t1'
                    : 'border-border-strong bg-card text-t2 hover:bg-sub hover:text-t1'
                }`}
              >
                {type === 'ALL' ? 'Todos' : type === 'OWN' ? 'Flota Propia' : 'Terceros'}
              </button>
            ))}

            <select
              aria-label="Filtrar acarreos por estatus"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as HaulageStatus | 'ALL');
                setCursorStack([]);
              }}
              className="h-8 rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs font-medium text-t1 focus:border-t1 focus:outline-none"
            >
              <option value="ALL">Todos los estatus</option>
              {HAULAGE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {HAULAGE_STATUS_LABELS[st]}
                </option>
              ))}
            </select>

            <select
              aria-label="Ordenar acarreos por fecha"
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value as 'desc' | 'asc');
                setCursorStack([]);
              }}
              className="h-8 rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs font-medium text-t1 focus:border-t1 focus:outline-none"
            >
              <option value="desc">Más recientes</option>
              <option value="asc">Más antiguos</option>
            </select>
          </div>
        </div>

        {!isAuthenticated ? (
          <div className="rounded-ctrl bg-sub px-3 py-4 text-center text-xs text-t2">
            Inicia sesión en el Panel General para gestionar acarreos y registrar hitos.
          </div>
        ) : haulagesQuery.isLoading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : haulagesQuery.isError ? (
          <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-xs text-t1">
            {haulagesQuery.error instanceof ApiProblemError
              ? haulagesQuery.error.detail
              : 'No se pudieron cargar los acarreos.'}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-ctrl bg-sub px-3 py-6 text-center text-xs text-t2">
            No hay acarreos registrados con los filtros actuales.
          </div>
        ) : (
          <div className="flex flex-col divide-y divide-hairline">
            {items.map((h) => {
              const nextMilestone = NEXT_STAGE[h.status];
              return (
                <div
                  key={h.id}
                  className="grid grid-cols-1 items-center gap-3 py-3 first:pt-0 last:pb-0 lg:grid-cols-[190px_1fr_120px]"
                >
                  <div>
                    <strong className="block text-xs font-semibold text-t1">
                      {h.containerSiglas}
                    </strong>
                    <span className="block text-[10.5px] text-muted">
                      {h.truckPlate} · {h.driverName}
                    </span>
                    <span className="mt-1 inline-flex rounded-chip bg-sub px-2 py-0.5 text-[10px] font-semibold text-t2">
                      {h.carrierType === 'OWN' ? 'Propio' : h.carrierName}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {STAGES.map((stage) => {
                      const timestamp = h[stage.field] as string | null;
                      const isCurr = h.status === stage.key;
                      const isDone = Boolean(timestamp) && !isCurr;
                      return (
                        <div
                          key={stage.key}
                          className={`rounded-ctrl border px-2.5 py-2 text-[10px] ${
                            isCurr
                              ? 'border-t1 bg-t1 text-sub'
                              : isDone
                                ? 'border-border-strong bg-sub text-t2'
                                : 'border-hairline bg-canvas text-muted'
                          }`}
                        >
                          <strong
                            className={`mb-0.5 block text-[10.5px] ${
                              isCurr ? 'text-card' : isDone ? 'text-t1' : 'text-t2'
                            }`}
                          >
                            {stage.label}
                          </strong>
                          <span>{formatHour(timestamp)}</span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex justify-end">
                    {nextMilestone ? (
                      <button
                        type="button"
                        disabled={advanceMutation.isPending}
                        onClick={() => {
                          advanceMutation.mutate({ haulageId: h.id, milestone: nextMilestone });
                        }}
                        className="min-h-9 rounded-ctrl border border-t1 bg-t1 px-3 text-[11px] font-semibold text-card hover:opacity-90 disabled:opacity-50"
                      >
                        Avanzar Hito
                      </button>
                    ) : (
                      <span className="inline-flex rounded-chip bg-act px-2.5 py-1 text-[10px] font-semibold text-t1">
                        Completado
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {isAuthenticated && items.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-[11px] text-muted">
            <span className="tabular-nums">
              Mostrando <strong className="text-t1">{rangeStart}</strong>–
              <strong className="text-t1">{rangeEnd}</strong> de{' '}
              <strong className="text-t1">{formatInt(totalCount)}</strong> · Página{' '}
              <strong className="text-t1">{pageNumber}</strong>
              {haulagesQuery.isFetching ? ' · Actualizando...' : ''}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={cursorStack.length === 0 || haulagesQuery.isFetching}
                onClick={() => {
                  setCursorStack((prev) => prev.slice(0, -1));
                }}
                className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[11px] font-semibold text-t1 hover:bg-sub disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Anterior</span>
              </button>
              <button
                type="button"
                disabled={!page?.hasMore || !page.nextCursor || haulagesQuery.isFetching}
                onClick={() => {
                  if (page?.nextCursor) {
                    setCursorStack((prev) => [...prev, page.nextCursor as string]);
                  }
                }}
                className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[11px] font-semibold text-t1 hover:bg-sub disabled:opacity-40"
              >
                <span>Siguiente</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
