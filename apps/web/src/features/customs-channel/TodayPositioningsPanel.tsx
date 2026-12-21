import { Fragment, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Download, Printer, RefreshCw, TrafficCone } from 'lucide-react';
import type {
  PositioningBatchDetailContract,
  PositioningBatchesPageContract,
} from '@almacen/contracts';
import { apiClient } from '@/shared/http/http-client';
import { ApiProblemError } from '@/shared/http/api-problem-error';
import { formatInt } from '@/shared/format/number';
import { downloadCsvFile, printListDocument } from '@/shared/export/export-list';
import { ListSkeleton, TableSkeleton } from '@/shared/ui/Skeleton';

type DetailFilter = 'MATCHED_IN_YARD' | 'NOT_IN_YARD' | 'ALL';

function getLocalIsoDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatTodayLabel(date = new Date()): string {
  const formatted = date.toLocaleDateString('es-VE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-VE', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface TodayPositioningsPanelProps {
  isAuthenticated: boolean;
  warehouseId?: string;
  onOpenPositioning: () => void;
}

export function TodayPositioningsPanel({
  isAuthenticated,
  warehouseId,
  onOpenPositioning,
}: TodayPositioningsPanelProps) {
  const todayIso = getLocalIsoDate();
  const todayLabel = formatTodayLabel();
  const [expandedBatchId, setExpandedBatchId] = useState<string | null>(null);
  const [renderedBatchId, setRenderedBatchId] = useState<string | null>(null);
  const [itemFilter, setItemFilter] = useState<DetailFilter>('MATCHED_IN_YARD');

  const todayBatchesQuery = useQuery({
    queryKey: ['customs-channel', 'positioning', 'today', todayIso, warehouseId ?? 'all'],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      params.set('scheduledFor', todayIso);
      params.set('limit', '50');
      if (warehouseId) params.set('warehouseId', warehouseId);
      return apiClient.get<PositioningBatchesPageContract>(
        `/customs-channel/positioning?${params.toString()}`,
        signal,
      );
    },
    enabled: isAuthenticated,
    retry: false,
  });

  const batchDetailQuery = useQuery({
    queryKey: ['customs-channel', 'positioning', 'detail', renderedBatchId],
    queryFn: ({ signal }) =>
      apiClient.get<PositioningBatchDetailContract>(
        `/customs-channel/positioning/${renderedBatchId ?? ''}`,
        signal,
      ),
    enabled: isAuthenticated && Boolean(renderedBatchId),
    retry: false,
  });

  const batches = todayBatchesQuery.data?.items ?? [];
  const summary = todayBatchesQuery.data?.summary;
  const totalBatches = summary?.totalBatches ?? batches.length;
  const totalMatched =
    summary?.totalMatched ?? batches.reduce((acc, batch) => acc + batch.matchedInYard, 0);

  const detail = batchDetailQuery.data;
  const filteredDetailItems = (detail?.items ?? []).filter((item) =>
    itemFilter === 'ALL' ? true : item.matchStatus === itemFilter,
  );

  const handleToggleBatch = (batchId: string) => {
    setExpandedBatchId((current) => {
      if (current === batchId) return null;
      setRenderedBatchId(batchId);
      setItemFilter('MATCHED_IN_YARD');
      return batchId;
    });
  };

  const handleExportCsv = () => {
    if (!detail) return;
    downloadCsvFile(
      `posicionamiento-${detail.scheduledFor}.csv`,
      ['Siglas', 'Resultado'],
      filteredDetailItems.map((item) => [
        item.siglas,
        item.matchStatus === 'MATCHED_IN_YARD' ? 'En patio' : 'No ubicado',
      ]),
    );
  };

  const handlePrint = () => {
    if (!detail) return;
    printListDocument({
      title: 'Lista de Trabajo de Posicionamiento SENIAT',
      subtitle: `Fecha programada: ${detail.scheduledFor} — Origen: ${detail.sourceFileName ?? 'Carga directa'}`,
      meta: [
        { label: 'Solicitados', value: formatInt(detail.totalRequested) },
        { label: 'En patio', value: formatInt(detail.matchedInYard) },
        { label: 'No ubicados', value: formatInt(detail.notInYard) },
      ],
      headers: ['#', 'Siglas Contenedor', 'Estatus'],
      rows: filteredDetailItems.map((item, idx) => [
        idx + 1,
        item.siglas,
        item.matchStatus === 'MATCHED_IN_YARD' ? 'EN PATIO (POSICIONAR)' : 'NO UBICADO',
      ]),
    });
  };

  return (
    <section
      aria-labelledby="today-positionings-heading"
      className="surface-card rounded-card border border-hairline bg-card px-5 py-4"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="today-positionings-heading"
            className="text-sm font-semibold leading-snug text-t1"
          >
            Posicionamientos programados para hoy
          </h2>
          <p className="mt-0.5 text-xs text-muted">{todayLabel}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!todayBatchesQuery.isLoading && batches.length > 0 && (
            <div className="flex items-center gap-4 text-xs">
              <div className="flex items-baseline gap-1.5">
                <strong className="font-semibold tabular-nums text-t1">
                  {formatInt(totalMatched)}
                </strong>
                <span className="text-muted">en patio</span>
              </div>
              <div className="h-3.5 w-px bg-hairline" aria-hidden="true" />
              <div className="flex items-baseline gap-1.5">
                <strong className="font-semibold tabular-nums text-t1">
                  {formatInt(totalBatches)}
                </strong>
                <span className="text-muted">{totalBatches === 1 ? 'lote' : 'lotes'}</span>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenPositioning}
            className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-3 text-xs font-semibold text-t1 transition-colors duration-150 hover:bg-sub focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-t1"
          >
            <TrafficCone className="h-3.5 w-3.5 text-t2" aria-hidden="true" />
            <span>Ir a Posicionamiento</span>
          </button>
        </div>
      </div>

      {todayBatchesQuery.isLoading ? (
        <TableSkeleton rows={3} columns={5} />
      ) : todayBatchesQuery.isError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-ctrl border border-hairline bg-canvas px-4 py-3 text-xs">
          <p className="text-t1">
            {todayBatchesQuery.error instanceof ApiProblemError
              ? todayBatchesQuery.error.detail
              : 'No se pudieron cargar los posicionamientos programados para hoy.'}
          </p>
          <button
            type="button"
            onClick={() => {
              void todayBatchesQuery.refetch();
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-3 text-xs font-semibold text-t1 transition-colors duration-150 hover:bg-sub focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-t1"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reintentar</span>
          </button>
        </div>
      ) : batches.length === 0 ? (
        <div className="flex flex-col items-start justify-between gap-3 rounded-ctrl border border-hairline bg-canvas px-4 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-ctrl bg-sub text-t2">
              <TrafficCone className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold text-t1">
                No hay posicionamientos programados para hoy
              </p>
              <p className="mt-0.5 text-xs text-muted">
                Importa o cruza la lista diaria del SENIAT con fecha de hoy para generar la lista de
                trabajo en patio.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenPositioning}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-ctrl border border-t1 bg-t1 px-3.5 text-xs font-semibold text-card transition-opacity duration-150 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-t1"
          >
            <span>Cargar lista SENIAT</span>
          </button>
        </div>
      ) : (
        <div className="-mx-5 overflow-x-auto">
          <table className="table-bleed w-full text-xs">
            <thead>
              <tr className="text-left text-[0.625rem] font-semibold text-muted">
                <th className="py-2.5 pr-3 pl-5">Origen</th>
                <th className="px-3 py-2.5 text-center">Solicitados</th>
                <th className="px-3 py-2.5 text-center">En patio</th>
                <th className="px-3 py-2.5 text-center">No ubicados</th>
                <th className="py-2.5 pr-5 pl-3 text-right">Lista de trabajo</th>
              </tr>
            </thead>
            <tbody>
              {batches.map((batch) => {
                const isExpanded = expandedBatchId === batch.id;
                return (
                  <Fragment key={batch.id}>
                    <tr
                      className={`transition-colors duration-150 ${
                        isExpanded ? 'bg-sub/45' : 'hover:bg-sub/40'
                      }`}
                    >
                      <td className="py-3 pr-3 pl-5">
                        <span className="block font-semibold text-t1">
                          {batch.sourceFileName ?? 'Carga directa'}
                        </span>
                        <span className="mt-0.5 block text-[0.6875rem] tabular-nums text-muted">
                          Cargado a las {formatTime(batch.createdAt)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center tabular-nums text-t1">
                        {formatInt(batch.totalRequested)}
                      </td>
                      <td className="px-3 py-3 text-center font-semibold tabular-nums text-t1">
                        {formatInt(batch.matchedInYard)}
                      </td>
                      <td className="px-3 py-3 text-center tabular-nums text-t2">
                        {formatInt(batch.notInYard)}
                      </td>
                      <td className="py-3 pr-5 pl-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => {
                            handleToggleBatch(batch.id);
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 transition-colors duration-150 hover:bg-sub focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-t1"
                        >
                          <span>{isExpanded ? 'Ocultar lista' : 'Ver lista'}</span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform duration-150 ${
                              isExpanded ? 'rotate-180' : 'rotate-0'
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      </td>
                    </tr>

                    <tr className={`bg-canvas ${isExpanded ? '' : 'detail-row-collapsed'}`}>
                      <td colSpan={5} className="p-0">
                        <div
                          className={`accordion-panel ${isExpanded ? 'is-open' : ''}`}
                          aria-hidden={!isExpanded}
                          onTransitionEnd={(e) => {
                            if (
                              e.propertyName === 'grid-template-rows' &&
                              !isExpanded &&
                              renderedBatchId === batch.id
                            ) {
                              setRenderedBatchId(null);
                            }
                          }}
                        >
                          <div className="min-h-0 overflow-hidden">
                            {(isExpanded || renderedBatchId === batch.id) && (
                              <div className="px-5 py-3.5">
                                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {(
                                      [
                                        ['MATCHED_IN_YARD', 'En patio'],
                                        ['NOT_IN_YARD', 'No ubicados'],
                                        ['ALL', 'Todos'],
                                      ] as const
                                    ).map(([key, label]) => (
                                      <button
                                        key={key}
                                        type="button"
                                        onClick={() => {
                                          setItemFilter(key);
                                        }}
                                        className={`inline-flex h-7.5 items-center rounded-ctrl border px-2.5 text-[0.6875rem] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-t1 ${
                                          itemFilter === key
                                            ? 'border-border-strong bg-sub font-semibold text-t1'
                                            : 'border-hairline bg-card font-medium text-t2 hover:border-border-strong hover:bg-sub/60 hover:text-t1'
                                        }`}
                                      >
                                        {label}
                                      </button>
                                    ))}
                                  </div>

                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={!detail || filteredDetailItems.length === 0}
                                      onClick={handleExportCsv}
                                      className="inline-flex h-7.5 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 transition-colors duration-150 hover:bg-sub focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-t1 disabled:opacity-40"
                                    >
                                      <Download className="h-3 w-3" aria-hidden="true" />
                                      <span>CSV</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={!detail || filteredDetailItems.length === 0}
                                      onClick={handlePrint}
                                      className="inline-flex h-7.5 items-center gap-1 rounded-ctrl border border-t1 bg-t1 px-2.5 text-[0.6875rem] font-semibold text-card transition-opacity duration-150 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-t1 disabled:opacity-40"
                                    >
                                      <Printer className="h-3 w-3" aria-hidden="true" />
                                      <span>Imprimir</span>
                                    </button>
                                  </div>
                                </div>

                                {batchDetailQuery.isLoading ? (
                                  <ListSkeleton rows={3} />
                                ) : batchDetailQuery.isError ? (
                                  <div className="flex items-center justify-between gap-2 py-2 text-xs text-t2">
                                    <span>
                                      No se pudo cargar el detalle de contenedores del lote.
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void batchDetailQuery.refetch();
                                      }}
                                      className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 hover:bg-sub focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-t1"
                                    >
                                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                                      <span>Reintentar</span>
                                    </button>
                                  </div>
                                ) : filteredDetailItems.length === 0 ? (
                                  <p className="py-2 text-xs text-muted">
                                    No hay contenedores en esta categoría para este lote.
                                  </p>
                                ) : (
                                  <ul className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
                                    {filteredDetailItems.map((item, idx) => (
                                      <li
                                        key={item.id}
                                        className="flex items-center justify-between gap-2 border-b border-hairline/70 py-1.5"
                                      >
                                        <div className="flex min-w-0 items-baseline gap-2">
                                          <span className="w-5 shrink-0 text-[0.6875rem] tabular-nums text-muted">
                                            {idx + 1}
                                          </span>
                                          <span className="truncate font-semibold tabular-nums text-t1">
                                            {item.siglas}
                                          </span>
                                        </div>
                                        <span
                                          className={`shrink-0 rounded-chip px-2 py-0.5 text-[0.65625rem] font-semibold ${
                                            item.matchStatus === 'MATCHED_IN_YARD'
                                              ? 'bg-act text-t1'
                                              : 'bg-sub text-t2'
                                          }`}
                                        >
                                          {item.matchStatus === 'MATCHED_IN_YARD'
                                            ? 'En patio'
                                            : 'No ubicado'}
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
