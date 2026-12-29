import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Printer, RefreshCw, TrafficCone } from 'lucide-react';
import type {
  PositioningBatchDetailContract,
  PositioningBatchesPageContract,
} from '@almacen/contracts';
import { apiClient } from '@/shared/http/http-client';
import { ApiProblemError } from '@/shared/http/api-problem-error';
import { formatInt } from '@/shared/format/number';
import { downloadCsvFile, printListDocument } from '@/shared/export/export-list';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { TableSkeleton } from '@/shared/ui/Skeleton';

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
  const [itemFilter, setItemFilter] = useState<DetailFilter>('MATCHED_IN_YARD');

  const latestBatchQuery = useQuery({
    queryKey: ['customs-channel', 'positioning', 'today', todayIso, warehouseId ?? 'all'],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ scheduledFor: todayIso, limit: '1' });
      if (warehouseId) params.set('warehouseId', warehouseId);
      return apiClient.get<PositioningBatchesPageContract>(
        `/customs-channel/positioning?${params.toString()}`,
        signal,
      );
    },
    enabled: isAuthenticated,
    retry: false,
  });

  const latestBatch = latestBatchQuery.data?.items[0] ?? null;

  const batchDetailQuery = useQuery({
    queryKey: ['customs-channel', 'positioning', 'detail', latestBatch?.id ?? 'none'],
    queryFn: ({ signal }) =>
      apiClient.get<PositioningBatchDetailContract>(
        `/customs-channel/positioning/${latestBatch?.id ?? ''}`,
        signal,
      ),
    enabled: isAuthenticated && Boolean(latestBatch?.id),
    retry: false,
  });

  const detail = batchDetailQuery.data;
  const filteredItems = (detail?.items ?? []).filter((item) =>
    itemFilter === 'ALL' ? true : item.matchStatus === itemFilter,
  );

  const handleExportCsv = () => {
    if (!detail) return;
    downloadCsvFile(
      `posicionamiento-${detail.scheduledFor}.csv`,
      ['Siglas', 'Resultado'],
      filteredItems.map((item) => [
        item.siglas,
        item.matchStatus === 'MATCHED_IN_YARD' ? 'En Patio · Posicionar' : 'No Ubicado',
      ]),
    );
  };

  const handlePrint = () => {
    if (!detail) return;
    printListDocument({
      title: 'Posicionamiento de Hoy · SENIAT',
      subtitle: `Fecha: ${detail.scheduledFor} — Origen: ${detail.sourceFileName ?? 'Carga directa'}`,
      meta: [
        { label: 'Solicitados', value: formatInt(detail.totalRequested) },
        { label: 'En patio', value: formatInt(detail.matchedInYard) },
        { label: 'No ubicados', value: formatInt(detail.notInYard) },
      ],
      headers: ['#', 'Siglas Contenedor', 'Resultado'],
      rows: filteredItems.map((item, idx) => [
        idx + 1,
        item.siglas,
        item.matchStatus === 'MATCHED_IN_YARD' ? 'EN PATIO · POSICIONAR' : 'NO UBICADO',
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
            Posicionamiento de Hoy{latestBatch ? ` · ${latestBatch.scheduledFor}` : ''}
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            {latestBatch
              ? `Origen: ${latestBatch.sourceFileName ?? 'Carga directa'} · ${formatInt(latestBatch.matchedInYard)} en patio / ${formatInt(latestBatch.notInYard)} no ubicados`
              : todayLabel}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenPositioning}
          className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-3 text-xs font-semibold text-t1 transition-colors duration-150 hover:bg-sub focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-t1"
        >
          <TrafficCone className="h-3.5 w-3.5 text-t2" aria-hidden="true" />
          <span>Ir a Posicionamiento</span>
        </button>
      </div>

      {latestBatchQuery.isLoading || (Boolean(latestBatch) && batchDetailQuery.isLoading) ? (
        <TableSkeleton rows={5} columns={3} />
      ) : latestBatchQuery.isError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-ctrl border border-hairline bg-canvas px-4 py-3 text-xs">
          <p className="text-t1">
            {latestBatchQuery.error instanceof ApiProblemError
              ? latestBatchQuery.error.detail
              : 'No se pudo cargar el posicionamiento.'}
          </p>
          <button
            type="button"
            onClick={() => {
              void latestBatchQuery.refetch();
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-3 text-xs font-semibold text-t1 transition-colors duration-150 hover:bg-sub"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reintentar</span>
          </button>
        </div>
      ) : !latestBatch ? (
        <div className="flex flex-col items-start justify-between gap-3 rounded-ctrl border border-hairline bg-canvas px-4 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-ctrl bg-sub text-t2">
              <TrafficCone className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold text-t1">
                No hay posicionamiento programado para hoy
              </p>
              <p className="mt-0.5 text-xs text-muted">
                Importa o cruza la lista diaria del SENIAT con fecha de hoy para generar la lista de
                patio.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenPositioning}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-ctrl border border-t1 bg-t1 px-3.5 text-xs font-semibold text-card transition-opacity duration-150 hover:opacity-90"
          >
            <span>Cargar lista SENIAT</span>
          </button>
        </div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <SegmentedControl
              ariaLabel="Filtrar contenedores por estado en patio"
              value={itemFilter}
              onChange={setItemFilter}
              options={[
                {
                  value: 'MATCHED_IN_YARD',
                  label: 'En Patio (Posicionar)',
                  badge: formatInt(latestBatch.matchedInYard),
                },
                {
                  value: 'NOT_IN_YARD',
                  label: 'No Ubicados',
                  badge: formatInt(latestBatch.notInYard),
                },
                {
                  value: 'ALL',
                  label: 'Todos',
                  badge: formatInt(latestBatch.matchedInYard + latestBatch.notInYard),
                },
              ]}
            />

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!detail || filteredItems.length === 0}
                onClick={handleExportCsv}
                className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-3 text-xs font-semibold text-t1 transition-colors hover:bg-sub disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                disabled={!detail || filteredItems.length === 0}
                onClick={handlePrint}
                className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-t1 bg-t1 px-3 text-xs font-semibold text-card transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Imprimir Lista</span>
              </button>
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <p className="rounded-ctrl bg-canvas px-4 py-4 text-center text-xs text-muted">
              No hay contenedores en esta categoría.
            </p>
          ) : (
            <div className="-mx-5 max-h-96 overflow-y-auto">
              <table className="table-bleed w-full text-xs">
                <thead className="sticky top-0 bg-card">
                  <tr className="text-left text-[0.625rem] font-semibold text-muted">
                    <th className="w-14 py-2.5 pr-2 pl-5">#</th>
                    <th className="px-2 py-2.5">Siglas</th>
                    <th className="py-2.5 pr-5 pl-2 text-right">Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map((item, idx) => (
                    <tr key={item.id} className="transition-colors hover:bg-sub/40">
                      <td className="py-2 pr-2 pl-5 tabular-nums text-muted">{idx + 1}</td>
                      <td className="px-2 py-2 font-semibold tabular-nums text-t1">
                        {item.siglas}
                      </td>
                      <td className="py-2 pr-5 pl-2 text-right">
                        <span
                          className={`inline-flex rounded-chip px-2 py-0.5 text-[0.65625rem] font-semibold ${
                            item.matchStatus === 'MATCHED_IN_YARD'
                              ? 'bg-act text-t1'
                              : 'bg-sub text-t2'
                          }`}
                        >
                          {item.matchStatus === 'MATCHED_IN_YARD'
                            ? 'En Patio · Posicionar'
                            : 'No Ubicado'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
