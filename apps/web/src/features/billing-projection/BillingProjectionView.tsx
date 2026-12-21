import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Plus, Printer, Search, X } from 'lucide-react';
import type {
  ContainersPageContract,
  PreliquidationContract,
  PreliquidationsPageContract,
  PreliquidationStatus,
  ServiceSheetsPageContract,
  TariffRateContract,
} from '@almacen/contracts';
import { apiClient } from '@/shared/http/http-client';
import { KpiValueSkeleton, TableSkeleton } from '@/shared/ui/Skeleton';
import { openOfficialPdf } from '@/shared/http/open-official-pdf';
import { ApiProblemError } from '@/shared/http/api-problem-error';
import { formatInt, formatMoney, formatNumber } from '@/shared/format/number';

const STATUS_LABELS: Record<PreliquidationStatus, string> = {
  DRAFT: 'Borrador',
  ISSUED: 'Emitida',
  SETTLED: 'Saldada',
  CANCELLED: 'Anulada',
};

const PAGE_SIZE = 20;

export function BillingProjectionView({ isAuthenticated }: { isAuthenticated: boolean }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<PreliquidationStatus | 'ALL'>('ALL');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const [settling, setSettling] = useState<PreliquidationContract | null>(null);
  const [paymentReference, setPaymentReference] = useState('');
  const [generateOpen, setGenerateOpen] = useState(false);
  const [containerId, setContainerId] = useState('');
  const [showAdjustments, setShowAdjustments] = useState(false);
  const [bolipuertosUsd, setBolipuertosUsd] = useState('0');
  const [discountUsd, setDiscountUsd] = useState('0');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => {
      clearTimeout(timer);
    };
  }, [search]);

  const currentCursor = cursorStack.at(-1);

  const containersQuery = useQuery({
    queryKey: ['containers', 'selector'],
    queryFn: ({ signal }) => apiClient.get<ContainersPageContract>('/containers?limit=100', signal),
    enabled: isAuthenticated && generateOpen,
    retry: false,
  });

  const sheetsQuery = useQuery({
    queryKey: ['yard-services', 'sheets', 'selector'],
    queryFn: ({ signal }) =>
      apiClient.get<ServiceSheetsPageContract>('/yard-services/sheets?limit=100', signal),
    enabled: isAuthenticated && generateOpen,
    retry: false,
  });

  const tariffsQuery = useQuery({
    queryKey: ['preliquidations', 'tariffs'],
    queryFn: ({ signal }) =>
      apiClient.get<TariffRateContract[]>('/preliquidations/tariffs', signal),
    enabled: isAuthenticated && generateOpen,
    retry: false,
  });

  const selectedContainer =
    (containersQuery.data?.items ?? []).find((c) => c.id === containerId) ?? null;
  const containerSheets = (sheetsQuery.data?.items ?? []).filter(
    (s) => s.containerId === containerId,
  );
  const tariffs = tariffsQuery.data ?? [];
  const baseStorageTariff = tariffs.find((t) => t.code === 'STORAGE_BASE')?.priceUsd ?? 0;
  const extraDayTariff = tariffs.find((t) => t.code === 'STORAGE_EXTRA_DAY')?.priceUsd ?? 0;

  // Regla: tarifa fija base (primeros 21 días libres) + tarifa diaria luego de 21 días + servicios de patio
  const autoStorageUsd = selectedContainer ? baseStorageTariff : 0;
  const extraDays = selectedContainer ? Math.max(0, selectedContainer.daysInYard - 21) : 0;
  const autoExtraStorageUsd =
    selectedContainer && selectedContainer.status !== 'LEGAL_ABANDONMENT'
      ? extraDays * extraDayTariff
      : 0;
  const autoServicesUsd = containerSheets.reduce((acc, s) => acc + s.quantity * s.unitPriceUsd, 0);
  const parsedBolipuertos = Number(bolipuertosUsd) || 0;
  const parsedDiscount = Number(discountUsd) || 0;
  const estimatedTotalUsd = Math.max(
    0,
    autoStorageUsd + autoExtraStorageUsd + autoServicesUsd + parsedBolipuertos - parsedDiscount,
  );

  const generateMutation = useMutation({
    mutationFn: () =>
      apiClient.post<PreliquidationContract>(
        '/preliquidations',
        {
          containerId,
          storageUsd: autoStorageUsd,
          extraStorageUsd: autoExtraStorageUsd,
          servicesUsd: autoServicesUsd,
          bolipuertosUsd: parsedBolipuertos,
          discountUsd: parsedDiscount,
        },
        { idempotencyKey: crypto.randomUUID() },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['preliquidations'] });
      setGenerateOpen(false);
      setContainerId('');
      setShowAdjustments(false);
      setBolipuertosUsd('0');
      setDiscountUsd('0');
    },
  });

  const listQuery = useQuery({
    queryKey: [
      'preliquidations',
      statusFilter,
      sortOrder,
      debouncedSearch,
      currentCursor ?? 'FIRST',
    ],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      params.set('limit', String(PAGE_SIZE));
      params.set('sortOrder', sortOrder);
      if (currentCursor) params.set('cursor', currentCursor);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (debouncedSearch) params.set('search', debouncedSearch);
      return apiClient.get<PreliquidationsPageContract>(
        `/preliquidations?${params.toString()}`,
        signal,
      );
    },
    enabled: isAuthenticated,
    retry: false,
  });

  const settleMutation = useMutation({
    mutationFn: (payload: { id: string; reference: string }) =>
      apiClient.post<PreliquidationContract>(`/preliquidations/${payload.id}/settle`, {
        paymentReference: payload.reference,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['preliquidations'] });
      setSettling(null);
      setPaymentReference('');
    },
  });

  const page = listQuery.data;
  const firstPageCached = qc.getQueryData<PreliquidationsPageContract>([
    'preliquidations',
    statusFilter,
    sortOrder,
    debouncedSearch,
    'FIRST',
  ]);
  const summary = page?.summary ?? firstPageCached?.summary ?? null;
  const items = page?.items ?? [];
  const totalCount = summary?.total ?? items.length;
  const totalUsd = summary?.totalUsd ?? items.reduce((acc, p) => acc + p.totalUsd, 0);
  const totalVes = items.reduce((acc, p) => acc + p.totalVes, 0);
  const pendingCount = summary?.issued ?? 0;
  const settledCount = summary?.settled ?? 0;
  const pageNumber = cursorStack.length + 1;
  const hasPrevious = cursorStack.length > 0;
  const hasNext = Boolean(page?.hasMore && page.nextCursor);

  return (
    <div className="flex flex-col gap-2.5">
      {/* KPI Strip */}
      <section className="grid grid-cols-1 rounded-card border border-hairline bg-card sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex min-h-26 flex-col justify-between p-4">
          <span className="text-[11px] text-muted">Proyección Operativa USD</span>
          {listQuery.isLoading ? (
            <KpiValueSkeleton />
          ) : (
            <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
              {formatMoney(totalUsd, 'USD', { decimals: 0 })}
            </strong>
          )}
          <span className="text-[10.5px] text-t3">Cargos acumulados en USD</span>
        </div>
        <div className="flex min-h-26 flex-col justify-between border-t border-hairline p-4 sm:border-t-0 sm:border-l">
          <span className="text-[11px] text-muted">Equivalente Bs (Tasa BCV)</span>
          {listQuery.isLoading ? (
            <KpiValueSkeleton />
          ) : (
            <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
              {formatNumber(totalVes, { decimals: 0 })}
            </strong>
          )}
          <span className="text-[10.5px] text-t3">Conversión oficial BCV</span>
        </div>
        <div className="flex min-h-26 flex-col justify-between border-t border-hairline p-4 lg:border-t-0 lg:border-l">
          <span className="text-[11px] text-muted">Por Saldar</span>
          {listQuery.isLoading ? (
            <KpiValueSkeleton />
          ) : (
            <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
              {formatInt(pendingCount)}
            </strong>
          )}
          <span className="text-[10.5px] text-t3">Previo a Pase de Salida</span>
        </div>
        <div className="flex min-h-26 flex-col justify-between border-t border-hairline p-4 sm:border-l lg:border-t-0">
          <span className="text-[11px] text-muted">Saldadas</span>
          {listQuery.isLoading ? (
            <KpiValueSkeleton />
          ) : (
            <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
              {formatInt(settledCount)}
            </strong>
          )}
          <span className="text-[10.5px] text-t3">Pagos verificados</span>
        </div>
      </section>

      {/* Tabla Preliquidaciones */}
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
                  setCursorStack([]);
                }}
                placeholder="Buscar correlativo, siglas o referencia de pago..."
                className="h-8 min-w-65 rounded-ctrl border border-border-strong bg-canvas pr-3 pl-8 text-xs text-t1 placeholder:text-t3 focus:border-t1 focus:outline-none"
              />
            </div>

            {(['ALL', 'ISSUED', 'SETTLED'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setStatusFilter(status);
                  setCursorStack([]);
                }}
                className={`rounded-chip border px-3 py-1.5 text-[11px] font-semibold ${
                  statusFilter === status
                    ? 'border-t1 bg-act text-t1'
                    : 'border-border-strong bg-card text-t2 hover:bg-sub hover:text-t1'
                }`}
              >
                {status === 'ALL' ? 'Todas' : STATUS_LABELS[status]}
              </button>
            ))}

            <select
              aria-label="Ordenar preliquidaciones por fecha"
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

          <button
            type="button"
            onClick={() => {
              setGenerateOpen(true);
            }}
            className="inline-flex h-8.5 items-center gap-1.5 rounded-ctrl bg-t1 px-3 text-xs font-semibold text-card hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Generar Preliquidación</span>
          </button>
        </div>

        {!isAuthenticated ? (
          <div className="rounded-ctrl bg-sub px-3 py-4 text-center text-xs text-t2">
            Inicia sesión en el Panel General para consultar y liquidar preliquidaciones.
          </div>
        ) : listQuery.isLoading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : listQuery.isError ? (
          <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-xs text-t1">
            {listQuery.error instanceof ApiProblemError
              ? listQuery.error.detail
              : 'No se pudieron cargar las preliquidaciones.'}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-ctrl bg-sub px-3 py-6 text-center text-xs text-t2">
            No hay preliquidaciones registradas con los filtros actuales.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-hairline text-left text-[10px] font-semibold text-muted">
                  <th className="px-2.5 py-2">Correlativo / Contenedor</th>
                  <th className="px-2.5 py-2 text-right">Total USD</th>
                  <th className="px-2.5 py-2 text-right">Tasa BCV</th>
                  <th className="px-2.5 py-2 text-right">Total Bs</th>
                  <th className="px-2.5 py-2">Estatus</th>
                  <th className="px-2.5 py-2 text-right">Acción</th>
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr
                    key={p.id}
                    className="border-b border-hairline last:border-b-0 hover:bg-sub/40"
                  >
                    <td className="px-2.5 py-3">
                      <span className="block font-semibold text-t1">{p.correlative}</span>
                      <span className="mt-0.5 block text-[10px] text-muted">
                        {p.containerSiglas}
                      </span>
                    </td>
                    <td className="px-2.5 py-3 text-right font-semibold tabular-nums text-t1">
                      {formatMoney(p.totalUsd, 'USD')}
                    </td>
                    <td className="px-2.5 py-3 text-right tabular-nums text-t2">
                      {formatNumber(p.exchangeRateBcv)}
                    </td>
                    <td className="px-2.5 py-3 text-right font-semibold tabular-nums text-t1">
                      {formatMoney(p.totalVes, 'VES')}
                    </td>
                    <td className="px-2.5 py-3">
                      <span className="inline-flex items-center rounded-chip bg-act px-2 py-1 text-[10px] font-semibold text-t1">
                        {STATUS_LABELS[p.status]}
                      </span>
                    </td>
                    <td className="px-2.5 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            void openOfficialPdf('PRELIQUIDATION', p.correlative);
                          }}
                          className="inline-flex min-h-8.5 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[11px] font-semibold text-t1 hover:bg-sub"
                        >
                          <Printer className="h-3 w-3" />
                          <span>PDF</span>
                        </button>
                        {p.status === 'ISSUED' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSettling(p);
                              setPaymentReference('');
                            }}
                            className="inline-flex min-h-8.5 items-center rounded-ctrl border border-t1 bg-t1 px-3 text-[11px] font-semibold text-card hover:opacity-90"
                          >
                            Registrar Pago
                          </button>
                        ) : (
                          <span className="text-[11px] text-muted">
                            {p.paymentReference ?? '—'}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalCount > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-[11px] text-muted">
            <span>
              Página <strong className="text-t1">{pageNumber}</strong> · Mostrando{' '}
              <strong className="text-t1">{items.length}</strong> de{' '}
              <strong className="text-t1">{formatInt(totalCount)}</strong> preliquidaciones
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!hasPrevious || listQuery.isFetching}
                onClick={() => {
                  setCursorStack((prev) => prev.slice(0, -1));
                }}
                className="inline-flex h-8 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[11px] font-semibold text-t1 hover:bg-sub disabled:opacity-45"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Anterior</span>
              </button>
              <button
                type="button"
                disabled={!hasNext || listQuery.isFetching}
                onClick={() => {
                  if (page?.nextCursor) {
                    setCursorStack((prev) => [...prev, page.nextCursor!]);
                  }
                }}
                className="inline-flex h-8 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[11px] font-semibold text-t1 hover:bg-sub disabled:opacity-45"
              >
                <span>Siguiente</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Modal Generar Preliquidación */}
      {generateOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-t1/45 p-4">
          <div className="flex w-full max-w-115 flex-col gap-3.5 rounded-card border border-t1 bg-card p-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-t1">Generar Preliquidación</h3>
                <p className="text-[11px] text-muted">
                  Calcula el total en USD y su equivalente en Bs a la tasa oficial BCV.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setGenerateOpen(false);
                }}
                className="rounded-ctrl p-1 text-t2 hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-t2">Contenedor</label>
              <select
                value={containerId}
                onChange={(e) => {
                  setContainerId(e.target.value);
                }}
                className="h-9.5 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
              >
                <option value="">
                  {containersQuery.isLoading
                    ? 'Cargando contenedores...'
                    : 'Selecciona un contenedor...'}
                </option>
                {(containersQuery.data?.items ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.siglas}
                  </option>
                ))}
              </select>
            </div>

            {selectedContainer && (
              <div className="flex flex-col gap-2 rounded-ctrl border border-hairline bg-canvas p-3 text-xs">
                <div className="flex items-center justify-between text-t2">
                  <span>Almacenaje base (primeros 21 días libres)</span>
                  <span className="font-semibold tabular-nums text-t1">
                    {formatMoney(autoStorageUsd, 'USD')}
                  </span>
                </div>
                {autoExtraStorageUsd > 0 && (
                  <div className="flex items-center justify-between text-t2">
                    <span>
                      Almacenaje adicional ({formatInt(extraDays)} días ×{' '}
                      {formatMoney(extraDayTariff, 'USD')}/día)
                    </span>
                    <span className="font-semibold tabular-nums text-t1">
                      {formatMoney(autoExtraStorageUsd, 'USD')}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-t2">
                  <span>Servicios de patio ({formatInt(containerSheets.length)} hoja(s))</span>
                  <span className="font-semibold tabular-nums text-t1">
                    {formatMoney(autoServicesUsd, 'USD')}
                  </span>
                </div>
                {parsedBolipuertos > 0 && (
                  <div className="flex items-center justify-between text-t2">
                    <span>Cargos Bolipuertos</span>
                    <span className="font-semibold tabular-nums text-t1">
                      {formatMoney(parsedBolipuertos, 'USD')}
                    </span>
                  </div>
                )}
                {parsedDiscount > 0 && (
                  <div className="flex items-center justify-between text-t2">
                    <span>Descuento autorizado</span>
                    <span className="font-semibold tabular-nums text-t1">
                      {formatMoney(-parsedDiscount, 'USD')}
                    </span>
                  </div>
                )}
                <div className="mt-1 flex items-center justify-between border-t border-hairline pt-2 text-t1">
                  <span className="font-semibold">Total estimado USD</span>
                  <strong className="text-sm font-semibold tabular-nums">
                    {formatMoney(estimatedTotalUsd, 'USD')}
                  </strong>
                </div>
              </div>
            )}

            {selectedContainer && (
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setShowAdjustments((prev) => !prev);
                  }}
                  className="text-[11px] font-semibold text-muted underline-offset-2 hover:text-t1 hover:underline"
                >
                  {showAdjustments
                    ? 'Ocultar ajustes adicionales'
                    : '+ Agregar Bolipuertos o descuento'}
                </button>

                {showAdjustments && (
                  <div className="mt-2 grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-t2">
                        Bolipuertos (USD)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={bolipuertosUsd}
                        onChange={(e) => {
                          setBolipuertosUsd(e.target.value);
                        }}
                        className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-t2">
                        Descuento (USD)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={discountUsd}
                        onChange={(e) => {
                          setDiscountUsd(e.target.value);
                        }}
                        className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {generateMutation.isError && (
              <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-[11px] text-t1">
                {generateMutation.error instanceof ApiProblemError
                  ? generateMutation.error.detail
                  : 'No fue posible generar la preliquidación.'}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setGenerateOpen(false);
                }}
                className="h-9 rounded-ctrl border border-border-strong bg-card px-3.5 text-xs font-semibold text-t1 hover:bg-sub"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!containerId || generateMutation.isPending}
                onClick={() => {
                  generateMutation.mutate();
                }}
                className="h-9 rounded-ctrl border border-t1 bg-t1 px-4 text-xs font-semibold text-card hover:opacity-90 disabled:opacity-50"
              >
                {generateMutation.isPending ? 'Generando...' : 'Emitir Preliquidación'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Registrar Pago */}
      {settling && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-t1/45 p-4">
          <div className="flex w-full max-w-115 flex-col gap-3.5 rounded-card border border-t1 bg-card p-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-t1">
                  Saldar Preliquidación · {settling.correlative}
                </h3>
                <p className="text-[11px] text-muted">
                  {formatMoney(settling.totalUsd, 'USD')} USD ·{' '}
                  {formatMoney(settling.totalVes, 'VES')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSettling(null);
                }}
                className="rounded-ctrl p-1 text-t2 hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-t2">
                Referencia bancaria / comprobante
              </label>
              <input
                value={paymentReference}
                onChange={(e) => {
                  setPaymentReference(e.target.value);
                }}
                placeholder="REF-0102-884920"
                className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
              />
            </div>

            {settleMutation.isError && (
              <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-[11px] text-t1">
                {settleMutation.error instanceof ApiProblemError
                  ? settleMutation.error.detail
                  : 'No fue posible registrar el pago.'}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setSettling(null);
                }}
                className="h-9 rounded-ctrl border border-border-strong bg-card px-3.5 text-xs font-semibold text-t1 hover:bg-sub"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={paymentReference.trim().length < 3 || settleMutation.isPending}
                onClick={() => {
                  settleMutation.mutate({ id: settling.id, reference: paymentReference.trim() });
                }}
                className="h-9 rounded-ctrl border border-t1 bg-t1 px-4 text-xs font-semibold text-card hover:opacity-90 disabled:opacity-50"
              >
                {settleMutation.isPending ? 'Registrando...' : 'Confirmar Pago'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
