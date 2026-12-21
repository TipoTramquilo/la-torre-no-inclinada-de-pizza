import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  ListChecks,
  Printer,
  X,
} from 'lucide-react';
import type {
  PositioningBatchContract,
  PositioningBatchDetailContract,
  PositioningBatchesPageContract,
  PositioningBatchesPageSummaryContract,
} from '@almacen/contracts';
import { apiClient } from '@/shared/http/http-client';
import { KpiValueSkeleton, TableSkeleton } from '@/shared/ui/Skeleton';
import { ApiProblemError } from '@/shared/http/api-problem-error';
import { formatInt } from '@/shared/format/number';
import { downloadCsvFile, printListDocument } from '@/shared/export/export-list';

const PAGE_SIZE = 20;
const CONTAINER_SIGLAS_REGEX = /\b[A-Z]{4}\d{6,7}\b/g;

function extractSiglasFromText(text: string): string[] {
  const upper = text.toUpperCase();
  const matches = upper.match(CONTAINER_SIGLAS_REGEX) ?? [];
  return [...new Set(matches)];
}

export function CustomsChannelView({ isAuthenticated }: { isAuthenticated: boolean }) {
  const qc = useQueryClient();
  const [scheduledFor, setScheduledFor] = useState(() => new Date().toISOString().slice(0, 10));
  const [rawSiglas, setRawSiglas] = useState('');
  const [sourceFileName, setSourceFileName] = useState('lista-seniat-manual.txt');
  const [fileFeedback, setFileFeedback] = useState<string | null>(null);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [itemFilter, setItemFilter] = useState<'MATCHED_IN_YARD' | 'NOT_IN_YARD' | 'ALL'>(
    'MATCHED_IN_YARD',
  );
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

  const batchDetailQuery = useQuery({
    queryKey: ['customs-channel', 'positioning', 'detail', selectedBatchId],
    queryFn: ({ signal }) =>
      apiClient.get<PositioningBatchDetailContract>(
        `/customs-channel/positioning/${selectedBatchId ?? ''}`,
        signal,
      ),
    enabled: isAuthenticated && Boolean(selectedBatchId),
    retry: false,
  });

  useEffect(() => {
    if (batchesQuery.data?.summary) {
      setCachedSummary(batchesQuery.data.summary);
    }
  }, [batchesQuery.data?.summary]);

  const createBatchMutation = useMutation({
    mutationFn: (payload: { scheduledFor: string; sourceFileName: string; siglasList: string[] }) =>
      apiClient.post<PositioningBatchContract>('/customs-channel/positioning', {
        scheduledFor: payload.scheduledFor,
        sourceFileName: payload.sourceFileName,
        siglasList: payload.siglasList,
      }),
    onSuccess: (created) => {
      setCursorStack([]);
      void qc.invalidateQueries({ queryKey: ['customs-channel', 'positioning'] });
      setRawSiglas('');
      setSourceFileName('lista-seniat-manual.txt');
      setFileFeedback(null);
      setItemFilter('MATCHED_IN_YARD');
      setSelectedBatchId(created.id);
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

  const handleFileImport = async (file: File | undefined) => {
    if (!file) return;
    setFileFeedback(null);
    try {
      const text = await file.text();
      const extracted = extractSiglasFromText(text);
      if (extracted.length === 0) {
        setFileFeedback(
          `No se detectaron siglas válidas (ej. MSCU1234567) en "${file.name}". Si es un PDF escaneado o Excel binario, exporta a CSV/TXT o pega las siglas manualmente.`,
        );
        return;
      }
      setSourceFileName(file.name);
      setRawSiglas(extracted.join('\n'));
      setFileFeedback(
        `${formatInt(extracted.length)} sigla(s) extraída(s) de "${file.name}". Revisa y presiona "Cruzar contra Inventario en Patio".`,
      );
    } catch {
      setFileFeedback(`No se pudo leer el archivo "${file.name}".`);
    }
  };

  const handleCrossList = () => {
    const siglasList = rawSiglas
      .split(/[\s,;]+/)
      .map((s) => s.trim().toUpperCase())
      .filter((s) => s.length >= 4);
    if (siglasList.length === 0) return;
    createBatchMutation.mutate({ scheduledFor, sourceFileName, siglasList });
  };

  const detail = batchDetailQuery.data;
  const filteredDetailItems = (detail?.items ?? []).filter((item) =>
    itemFilter === 'ALL' ? true : item.matchStatus === itemFilter,
  );

  const handleExportWorkListCsv = () => {
    if (!detail) return;
    downloadCsvFile(
      `lista-trabajo-posicionamiento-${detail.scheduledFor}.csv`,
      ['Siglas', 'Resultado'],
      filteredDetailItems.map((i) => [
        i.siglas,
        i.matchStatus === 'MATCHED_IN_YARD' ? 'Ubicado en Patio' : 'No Encontrado en Patio',
      ]),
    );
  };

  const handlePrintWorkList = () => {
    if (!detail) return;
    printListDocument({
      title: 'Lista de Trabajo de Posicionamiento SENIAT',
      subtitle: `Fecha programada: ${detail.scheduledFor} · Origen: ${detail.sourceFileName ?? 'Carga directa'}`,
      meta: [
        { label: 'Solicitados', value: formatInt(detail.totalRequested) },
        { label: 'En Patio (Lista de Trabajo)', value: formatInt(detail.matchedInYard) },
        { label: 'No Ubicados', value: formatInt(detail.notInYard) },
      ],
      headers: ['#', 'Siglas Contenedor', 'Estatus'],
      rows: filteredDetailItems.map((i, idx) => [
        idx + 1,
        i.siglas,
        i.matchStatus === 'MATCHED_IN_YARD' ? 'EN PATIO (POSICIONAR)' : 'NO UBICADO',
      ]),
    });
  };

  return (
    <div className="flex flex-col gap-2.5">
      <section className="grid grid-cols-1 rounded-card border border-hairline bg-card sm:grid-cols-3">
        <div className="flex min-h-26 flex-col justify-between p-4">
          <span className="text-[11px] text-muted">Lotes de Posicionamiento</span>
          {batchesQuery.isLoading && !summary ? (
            <KpiValueSkeleton />
          ) : (
            <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
              {formatInt(totalBatches)}
            </strong>
          )}
          <span className="text-[10.5px] text-t3">Cruces diarios SENIAT</span>
        </div>
        <div className="flex min-h-26 flex-col justify-between border-t border-hairline p-4 sm:border-t-0 sm:border-l">
          <span className="text-[11px] text-muted">Ubicados en Patio</span>
          {batchesQuery.isLoading && !summary ? (
            <KpiValueSkeleton />
          ) : (
            <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
              {formatInt(totalMatched)}
            </strong>
          )}
          <span className="text-[10.5px] text-t3">Listos para lista de trabajo</span>
        </div>
        <div className="flex min-h-26 flex-col justify-between border-t border-hairline p-4 sm:border-t-0 sm:border-l">
          <span className="text-[11px] text-muted">No Encontrados en Patio</span>
          {batchesQuery.isLoading && !summary ? (
            <KpiValueSkeleton />
          ) : (
            <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
              {formatInt(totalNotInYard)}
            </strong>
          )}
          <span className="text-[10.5px] text-t3">Pendientes por arribo o verificación</span>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-3">
        <section className="rounded-card border border-hairline bg-card p-4">
          <h2 className="mb-2 text-[13px] font-semibold text-t1">Cruce Lista Diaria SENIAT</h2>
          <p className="mb-3 text-[11px] text-muted">
            Importa el archivo diario del SENIAT (CSV, TXT, PDF o Excel) o pega las siglas para
            generar la lista de trabajo del día siguiente.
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
              <label
                htmlFor="seniat-file-upload"
                className="mb-1 flex cursor-pointer items-center justify-center gap-1.5 rounded-ctrl border border-dashed border-border-strong bg-canvas px-3 py-2.5 text-[11px] font-semibold text-t2 hover:border-t1 hover:text-t1"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Cargar archivo SENIAT (CSV / TXT / PDF)</span>
              </label>
              <input
                id="seniat-file-upload"
                type="file"
                accept=".csv,.txt,.pdf,.xlsx,.xls"
                onChange={(e) => {
                  void handleFileImport(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />
              {fileFeedback && (
                <p className="mt-1.5 rounded-ctrl bg-sub px-2.5 py-1.5 text-[10.5px] text-t1">
                  {fileFeedback}
                </p>
              )}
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
              {createBatchMutation.isPending ? 'Cruzando...' : 'Cruzar y Generar Lista de Trabajo'}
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
            <TableSkeleton rows={5} columns={6} />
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
                    <th className="px-2.5 py-2 text-right">Lista de Trabajo</th>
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
                      <td className="px-2.5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setItemFilter('MATCHED_IN_YARD');
                            setSelectedBatchId(b.id);
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[10.5px] font-semibold text-t1 hover:bg-sub"
                        >
                          <ListChecks className="h-3 w-3" />
                          <span>Ver lista</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {isAuthenticated && batches.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-[11px] text-muted">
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
                  className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[11px] font-semibold text-t1 hover:bg-sub disabled:opacity-40"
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

      {/* Modal Lista de Trabajo del Día Siguiente (RF-21) */}
      {selectedBatchId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-t1/45 p-4"
        >
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col gap-3 rounded-card border border-t1 bg-card p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-t1">
                  Lista de Trabajo · Posicionamiento {detail?.scheduledFor ?? ''}
                </h3>
                <p className="text-[11px] text-muted">
                  Origen: {detail?.sourceFileName ?? 'Carga directa'} ·{' '}
                  {detail
                    ? `${formatInt(detail.matchedInYard)} en patio / ${formatInt(detail.notInYard)} no ubicados`
                    : 'Cargando detalle...'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar lista de trabajo"
                onClick={() => {
                  setSelectedBatchId(null);
                }}
                className="rounded-ctrl p-1 text-muted hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['MATCHED_IN_YARD', 'En Patio (Posicionar)'],
                    ['NOT_IN_YARD', 'No Ubicados'],
                    ['ALL', 'Todos'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setItemFilter(key);
                    }}
                    className={`rounded-chip border px-2.5 py-1 text-[11px] font-semibold ${
                      itemFilter === key
                        ? 'border-t1 bg-act text-t1'
                        : 'border-border-strong bg-card text-t2 hover:bg-sub'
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
                  onClick={handleExportWorkListCsv}
                  className="inline-flex h-8 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-3 text-[11px] font-semibold text-t1 hover:bg-sub disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  disabled={!detail || filteredDetailItems.length === 0}
                  onClick={handlePrintWorkList}
                  className="inline-flex h-8 items-center gap-1 rounded-ctrl border border-t1 bg-t1 px-3 text-[11px] font-semibold text-card hover:opacity-90 disabled:opacity-40"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Imprimir Lista</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto rounded-ctrl border border-hairline">
              {batchDetailQuery.isLoading ? (
                <div className="p-3">
                  <TableSkeleton rows={5} columns={3} />
                </div>
              ) : filteredDetailItems.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted">
                  No hay contenedores en esta categoría.
                </div>
              ) : (
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-hairline bg-sub/50 text-left text-[10px] font-semibold text-muted">
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Siglas</th>
                      <th className="px-3 py-2">Resultado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDetailItems.map((item, idx) => (
                      <tr
                        key={item.id}
                        className="border-b border-hairline last:border-b-0 hover:bg-sub/40"
                      >
                        <td className="px-3 py-2 tabular-nums text-muted">{idx + 1}</td>
                        <td className="px-3 py-2 font-semibold text-t1">{item.siglas}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-flex rounded-chip px-2 py-0.5 text-[10px] font-semibold ${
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
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
