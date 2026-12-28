import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  Banknote,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock,
  DollarSign,
  Download,
  Plus,
  Printer,
  Search,
  Tags,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ContainersPageContract,
  PreliquidationContract,
  PreliquidationsPageContract,
  PreliquidationStatus,
  ProjectedBalanceContract,
  ServiceSheetsPageContract,
  TariffRateContract,
} from '@almacen/contracts';
import { apiClient } from '@/shared/http/http-client';
import { KpiStrip } from '@/shared/ui/KpiStrip';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { Select } from '@/shared/ui/Select';
import { TableSkeleton } from '@/shared/ui/Skeleton';
import { openOfficialPdf } from '@/shared/http/open-official-pdf';
import { ApiProblemError, getErrorMessage } from '@/shared/http/api-problem-error';
import { formatInt, formatMoney, formatNumber } from '@/shared/format/number';

const STATUS_LABELS: Record<PreliquidationStatus, string> = {
  DRAFT: 'Borrador',
  ISSUED: 'Emitida',
  SETTLED: 'Saldada',
  CANCELLED: 'Anulada',
};

const PAGE_SIZE = 10;

function exportProjectedBalanceCsv(data: ProjectedBalanceContract): void {
  const esc = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const rows: string[] = [
    ['Seccion', 'Concepto', 'Contenedores', 'Ingresos USD', 'Egresos USD', 'Neto USD']
      .map(esc)
      .join(','),
    [
      'Resumen',
      'Estimado Transito / Patio',
      data.inTransitContainers + data.inYardContainers,
      data.estimatedTransitAndYardRevenueUsd.toFixed(2),
      '0.00',
      '',
    ]
      .map(esc)
      .join(','),
    [
      'Resumen',
      'Total Proyectado',
      data.preliquidatedContainers,
      data.projectedRevenueUsd.toFixed(2),
      data.projectedExpenseUsd.toFixed(2),
      data.projectedNetUsd.toFixed(2),
    ]
      .map(esc)
      .join(','),
  ];

  const appendGroup = (
    section: string,
    items: readonly {
      label: string;
      containersCount: number;
      projectedRevenueUsd: number;
      projectedExpenseUsd: number;
    }[],
  ) => {
    for (const item of items) {
      const net = item.projectedRevenueUsd - item.projectedExpenseUsd;
      rows.push(
        [
          section,
          item.label,
          item.containersCount,
          item.projectedRevenueUsd.toFixed(2),
          item.projectedExpenseUsd.toFixed(2),
          net.toFixed(2),
        ]
          .map(esc)
          .join(','),
      );
    }
  };

  appendGroup('Por Consignatario', data.byConsignee);
  appendGroup('Por Agente Aduanal', data.byCustomsAgent);
  appendGroup('Por Servicio', data.byServiceType);

  const blob = new Blob([`\uFEFF${rows.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `balance-proyectado-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}

export function BillingProjectionView({
  isAuthenticated,
  isCustomsAgent = false,
  canManageAdminViews = false,
}: {
  isAuthenticated: boolean;
  isCustomsAgent?: boolean;
  canManageAdminViews?: boolean;
}) {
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
  const [tariffsOpen, setTariffsOpen] = useState(false);
  const [balanceOpen, setBalanceOpen] = useState(false);
  const [newTariffCode, setNewTariffCode] = useState('');
  const [newTariffName, setNewTariffName] = useState('');
  const [newTariffPriceUsd, setNewTariffPriceUsd] = useState('0');
  const [editingPrices, setEditingPrices] = useState<Record<string, string>>({});
  const [cancelling, setCancelling] = useState<PreliquidationContract | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => {
      clearTimeout(timer);
    };
  }, [search]);

  const currentCursor = cursorStack.at(-1);

  const [actionError, setActionError] = useState<string | null>(null);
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
    queryKey: ['preliquidations', 'tariffs', tariffsOpen ? 'all' : 'active'],
    queryFn: ({ signal }) =>
      apiClient.get<TariffRateContract[]>(
        tariffsOpen ? '/preliquidations/tariffs?includeInactive=true' : '/preliquidations/tariffs',
        signal,
      ),
    enabled: isAuthenticated && (generateOpen || tariffsOpen),
    retry: false,
  });

  const projectedBalanceQuery = useQuery({
    queryKey: ['preliquidations', 'projected-balance'],
    queryFn: ({ signal }) =>
      apiClient.get<ProjectedBalanceContract>('/preliquidations/projected-balance', signal),
    enabled: isAuthenticated && balanceOpen,
    retry: false,
  });

  const createTariffMutation = useMutation({
    mutationFn: () =>
      apiClient.post<TariffRateContract>('/preliquidations/tariffs', {
        code: newTariffCode.trim().toUpperCase(),
        name: newTariffName.trim(),
        priceUsd: Number(newTariffPriceUsd) || 0,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['preliquidations', 'tariffs'] });
      setNewTariffCode('');
      setNewTariffName('');
      setNewTariffPriceUsd('0');
    },
  });

  const updateTariffMutation = useMutation({
    mutationFn: (payload: { id: string; priceUsd?: number; isActive?: boolean }) =>
      apiClient.request<TariffRateContract>(`/preliquidations/tariffs/${payload.id}`, {
        method: 'PATCH',
        body: {
          ...(payload.priceUsd !== undefined ? { priceUsd: payload.priceUsd } : {}),
          ...(payload.isActive !== undefined ? { isActive: payload.isActive } : {}),
        },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['preliquidations', 'tariffs'] });
    },
  });

  const deleteTariffMutation = useMutation({
    mutationFn: (id: string) =>
      apiClient.request<void>(`/preliquidations/tariffs/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['preliquidations', 'tariffs'] });
    },
  });

  const cancelPreliqMutation = useMutation({
    mutationFn: (payload: { id: string; reason: string }) =>
      apiClient.request<PreliquidationContract>(`/preliquidations/${payload.id}/cancel`, {
        method: 'PATCH',
        body: { reason: payload.reason },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['preliquidations'] });
      setCancelling(null);
      setCancelReason('');
    },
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
    <div className="flex flex-col gap-4">
      {/* KPI Strip */}
      <KpiStrip
        items={[
          {
            id: 'total-usd',
            label: 'Proyección Operativa USD',
            icon: DollarSign,
            value: formatMoney(totalUsd, 'USD', { decimals: 0 }),
            caption: 'Cargos acumulados en USD',
            loading: listQuery.isLoading,
          },
          {
            id: 'total-ves',
            label: 'Equivalente Bs (Tasa BCV)',
            icon: Banknote,
            value: formatNumber(totalVes, { decimals: 0 }),
            caption: 'Conversión oficial BCV',
            loading: listQuery.isLoading,
          },
          {
            id: 'pending',
            label: 'Por Saldar',
            icon: Clock,
            value: formatInt(pendingCount),
            caption: 'Previo a Pase de Salida',
            loading: listQuery.isLoading,
          },
          {
            id: 'settled',
            label: 'Saldadas',
            icon: CircleCheck,
            value: formatInt(settledCount),
            caption: 'Pagos verificados',
            loading: listQuery.isLoading,
          },
        ]}
      />

      {/* Tabla Preliquidaciones */}
      <section className="surface-card rounded-card border border-hairline bg-card px-5 py-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-auto">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCursorStack([]);
                }}
                placeholder="Buscar correlativo, siglas o referencia de pago..."
                className="h-8 w-full rounded-ctrl border border-border-strong bg-canvas pr-3 pl-8 text-xs text-t1 placeholder:text-t3 focus:border-t1 sm:min-w-56 2xl:min-w-64"
              />
            </div>

            <SegmentedControl
              ariaLabel="Filtrar preliquidaciones por estatus"
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setCursorStack([]);
              }}
              options={[
                { value: 'ALL', label: 'Todas' },
                { value: 'ISSUED', label: STATUS_LABELS.ISSUED },
                { value: 'SETTLED', label: STATUS_LABELS.SETTLED },
              ]}
            />

            <Select
              aria-label="Ordenar preliquidaciones por fecha"
              value={sortOrder}
              onChange={(val) => {
                setSortOrder(val as 'desc' | 'asc');
                setCursorStack([]);
              }}
              options={[
                { value: 'desc', label: 'Más recientes' },
                { value: 'asc', label: 'Más antiguos' },
              ]}
              className="h-8 rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs font-medium text-t1 hover:bg-sub/60"
            />
          </div>

          {!isCustomsAgent && (
            <div className="flex flex-wrap items-center gap-2">
              {canManageAdminViews && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setTariffsOpen(true);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-3 text-xs font-semibold text-t1 hover:bg-sub"
                  >
                    <Tags className="h-3.5 w-3.5" />
                    <span>Tarifario (Bs/USD)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBalanceOpen(true);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-3 text-xs font-semibold text-t1 hover:bg-sub"
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    <span>Balance Proyectado</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setGenerateOpen(true);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-t1 bg-t1 px-3 text-xs font-semibold text-card hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Generar Preliquidación</span>
              </button>
            </div>
          )}
        </div>

        {actionError && (
          <div
            role="alert"
            className="mb-3 flex items-center justify-between gap-2 rounded-ctrl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
          >
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => {
                setActionError(null);
              }}
              className="rounded-ctrl border border-red-400/60 bg-card px-2 py-0.5 text-[0.6875rem] font-semibold text-t1 hover:bg-sub"
            >
              Cerrar
            </button>
          </div>
        )}

        {(createTariffMutation.isError ||
          updateTariffMutation.isError ||
          deleteTariffMutation.isError) && (
          <div
            role="alert"
            className="mb-3 rounded-ctrl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
          >
            {getErrorMessage(
              createTariffMutation.error ??
                updateTariffMutation.error ??
                deleteTariffMutation.error,
              'No se pudo actualizar el tarifario.',
            )}
          </div>
        )}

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
          <div className="-mx-5 overflow-x-auto">
            <table className="table-bleed w-full text-xs">
              <thead>
                <tr className="text-left text-[0.625rem] font-semibold text-muted">
                  <th className="py-2.5 pr-2 pl-5 2xl:pr-3">Correlativo / Contenedor</th>
                  <th className="px-2 py-2.5 text-right 2xl:px-3">Total USD</th>
                  <th className="px-2 py-2.5 text-right 2xl:px-3">Tasa BCV</th>
                  <th className="py-2.5 pr-4 pl-2 text-right 2xl:pr-6 2xl:pl-3">Total Bs</th>
                  <th className="px-2 py-2.5 2xl:px-3">Estatus</th>
                  <th className="py-2.5 pr-5 pl-2 text-right 2xl:pl-3">Acción</th>
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p.id} className="transition-colors hover:bg-sub/40">
                    <td className="py-3 pr-2 pl-5 whitespace-nowrap 2xl:pr-3">
                      <span className="block font-semibold tabular-nums text-t1">
                        {p.correlative}
                      </span>
                      <span className="mt-0.5 block text-[0.65625rem] tabular-nums text-muted">
                        {p.containerSiglas}
                      </span>
                    </td>
                    <td className="px-2 py-3 text-right whitespace-nowrap font-semibold tabular-nums text-t1 2xl:px-3">
                      {formatMoney(p.totalUsd, 'USD')}
                    </td>
                    <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums text-t2 2xl:px-3">
                      {formatNumber(p.exchangeRateBcv)}
                    </td>
                    <td className="py-3 pr-4 pl-2 text-right whitespace-nowrap font-semibold tabular-nums text-t1 2xl:pr-6 2xl:pl-3">
                      {formatMoney(p.totalVes, 'VES')}
                    </td>
                    <td className="px-2 py-3 whitespace-nowrap 2xl:px-3">
                      <span className="inline-flex items-center rounded-chip bg-act px-2 py-0.5 text-[0.65625rem] font-semibold text-t1">
                        {STATUS_LABELS[p.status]}
                      </span>
                    </td>
                    <td className="py-3 pr-5 pl-2 text-right whitespace-nowrap 2xl:pl-3">
                      <div className="inline-flex items-center justify-end gap-2.5">
                        {!isCustomsAgent && p.status === 'ISSUED' ? (
                          <div className="inline-flex items-center gap-1.5">
                            {canManageAdminViews && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCancelling(p);
                                  setCancelReason('');
                                }}
                                title="Anular preliquidación"
                                aria-label="Anular preliquidación"
                                className="inline-flex size-8 items-center justify-center rounded-ctrl border border-border-strong bg-card text-t2 transition-colors hover:bg-sub hover:text-t1"
                              >
                                <Ban className="h-3.5 w-3.5 shrink-0" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setSettling(p);
                                setPaymentReference('');
                              }}
                              className="inline-flex h-8 items-center rounded-ctrl border border-t1 bg-t1 px-3 text-[0.6875rem] font-semibold text-card hover:opacity-90"
                            >
                              Registrar Pago
                            </button>
                          </div>
                        ) : (
                          <span className="inline-block min-w-28 text-right font-mono text-[0.6875rem] text-muted">
                            {p.paymentReference ?? '—'}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            void (async () => {
                              setActionError(null);
                              try {
                                await openOfficialPdf('PRELIQUIDATION', p.correlative);
                              } catch (err: unknown) {
                                setActionError(
                                  getErrorMessage(
                                    err,
                                    'No fue posible descargar el PDF de la preliquidación.',
                                  ),
                                );
                              }
                            })();
                          }}
                          className="inline-flex h-8 w-16 items-center justify-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 transition-colors hover:bg-sub"
                        >
                          <Printer className="h-3.5 w-3.5 shrink-0" />
                          <span>PDF</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalCount > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-[0.6875rem] text-muted">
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
                className="inline-flex h-8 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 hover:bg-sub disabled:opacity-45"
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
                className="inline-flex h-8 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 hover:bg-sub disabled:opacity-45"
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
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Generar Preliquidación"
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65"
        >
          <div className="flex w-full max-w-115 flex-col gap-3.5 rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-t1">Generar Preliquidación</h3>
                <p className="text-[0.6875rem] text-muted">
                  Calcula el total en USD y su equivalente en Bs a la tasa oficial BCV.
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar modal"
                onClick={() => {
                  setGenerateOpen(false);
                }}
                className="rounded-ctrl p-1 text-t2 hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                Contenedor
              </label>
              <Select
                aria-label="Contenedor"
                value={containerId}
                onChange={setContainerId}
                searchable
                searchPlaceholder="Buscar contenedor por siglas..."
                emptyMessage="No se encontraron contenedores."
                placeholder={
                  containersQuery.isLoading
                    ? 'Cargando contenedores...'
                    : 'Selecciona un contenedor...'
                }
                options={(containersQuery.data?.items ?? []).map((c) => ({
                  value: c.id,
                  label: c.siglas,
                }))}
                className="h-9.5 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
              />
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
                  className="text-[0.6875rem] font-semibold text-muted underline-offset-2 hover:text-t1 hover:underline"
                >
                  {showAdjustments
                    ? 'Ocultar ajustes adicionales'
                    : '+ Agregar Bolipuertos o descuento'}
                </button>

                {showAdjustments && (
                  <div className="mt-2 grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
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
                      <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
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
              <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-[0.6875rem] text-t1">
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
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Saldar Preliquidación"
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65"
        >
          <div className="flex w-full max-w-115 flex-col gap-3.5 rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-t1">
                  Saldar Preliquidación · {settling.correlative}
                </h3>
                <p className="text-[0.6875rem] text-muted">
                  {formatMoney(settling.totalUsd, 'USD')} USD ·{' '}
                  {formatMoney(settling.totalVes, 'VES')}
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar modal"
                onClick={() => {
                  setSettling(null);
                }}
                className="rounded-ctrl p-1 text-t2 hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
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
              <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-[0.6875rem] text-t1">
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

      {/* Modal Anular Preliquidación (RF-26) */}
      {cancelling && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65">
          <div className="flex w-full max-w-md flex-col gap-3 rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-t1">
                Anular Preliquidación · {cancelling.correlative}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCancelling(null);
                }}
                className="rounded-ctrl p-1 text-t2 hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              value={cancelReason}
              onChange={(e) => {
                setCancelReason(e.target.value);
              }}
              placeholder="Motivo de anulación..."
              className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
            />
            {cancelPreliqMutation.isError && (
              <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-[0.6875rem] text-t1">
                {cancelPreliqMutation.error instanceof ApiProblemError
                  ? cancelPreliqMutation.error.detail
                  : 'No se pudo anular la preliquidación.'}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCancelling(null);
                }}
                className="h-9 rounded-ctrl border border-border-strong bg-card px-3.5 text-xs font-semibold text-t1 hover:bg-sub"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={cancelReason.trim().length < 3 || cancelPreliqMutation.isPending}
                onClick={() => {
                  cancelPreliqMutation.mutate({ id: cancelling.id, reason: cancelReason.trim() });
                }}
                className="h-9 rounded-ctrl border border-red-700 bg-red-700 px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {cancelPreliqMutation.isPending ? 'Anulando...' : 'Confirmar Anulación'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tarifario Bs / USD (RF-26) */}
      {tariffsOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65">
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col gap-3 rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-t1">Tarifario Vigente en USD y Bs</h3>
                <p className="text-[0.6875rem] text-muted">
                  Administra precios base, almacenaje diario adicional y tarifas operativas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTariffsOpen(false);
                }}
                className="rounded-ctrl p-1 text-t2 hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 rounded-ctrl border border-hairline bg-canvas p-3 sm:grid-cols-4">
              <input
                value={newTariffCode}
                onChange={(e) => {
                  setNewTariffCode(e.target.value);
                }}
                placeholder="Código (ej. STORAGE_BASE)"
                className="h-8 rounded-ctrl border border-border-strong bg-card px-2.5 text-xs uppercase text-t1"
              />
              <input
                value={newTariffName}
                onChange={(e) => {
                  setNewTariffName(e.target.value);
                }}
                placeholder="Nombre del concepto"
                className="h-8 rounded-ctrl border border-border-strong bg-card px-2.5 text-xs text-t1 sm:col-span-2"
              />
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={newTariffPriceUsd}
                  onChange={(e) => {
                    setNewTariffPriceUsd(e.target.value);
                  }}
                  placeholder="USD"
                  className="h-8 w-24 rounded-ctrl border border-border-strong bg-card px-2 text-xs text-t1"
                />
                <button
                  type="button"
                  disabled={
                    createTariffMutation.isPending ||
                    newTariffCode.trim().length < 2 ||
                    newTariffName.trim().length < 3
                  }
                  onClick={() => {
                    createTariffMutation.mutate();
                  }}
                  className="h-8 flex-1 rounded-ctrl border border-t1 bg-t1 px-2.5 text-xs font-semibold text-card disabled:opacity-50"
                >
                  Agregar
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto rounded-ctrl border border-hairline">
              {tariffsQuery.isError ? (
                <div
                  role="alert"
                  className="m-3 rounded-ctrl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
                >
                  {getErrorMessage(tariffsQuery.error, 'No se pudo cargar el tarifario.')}
                </div>
              ) : (
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-hairline bg-sub/50 text-left text-[0.625rem] text-muted">
                      <th className="px-3 py-2">Código</th>
                      <th className="px-3 py-2">Concepto</th>
                      <th className="px-3 py-2 text-right">Precio USD</th>
                      <th className="px-3 py-2 text-right">Equivalente Bs</th>
                      <th className="px-3 py-2 text-right">Estado / Guardar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(tariffsQuery.data ?? []).map((t) => {
                      const draftPrice = editingPrices[t.id] ?? String(t.priceUsd);
                      return (
                        <tr key={t.id} className="border-b border-hairline last:border-b-0">
                          <td className="px-3 py-2 font-mono text-[0.6875rem] font-semibold text-t1">
                            {t.code}
                          </td>
                          <td className="px-3 py-2 text-t1">{t.name}</td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={draftPrice}
                              onChange={(e) => {
                                setEditingPrices((prev) => ({ ...prev, [t.id]: e.target.value }));
                              }}
                              className="h-7 w-24 rounded-ctrl border border-border-strong bg-canvas px-2 text-right text-xs tabular-nums text-t1"
                            />
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-t2">
                            {t.priceVes !== undefined ? formatMoney(t.priceVes, 'VES') : '—'}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={updateTariffMutation.isPending}
                                onClick={() => {
                                  updateTariffMutation.mutate({
                                    id: t.id,
                                    priceUsd: Number(draftPrice) || 0,
                                  });
                                }}
                                className="h-7 rounded-ctrl border border-t1 bg-t1 px-2 text-[0.6875rem] font-semibold text-card disabled:opacity-50"
                              >
                                Guardar
                              </button>
                              <button
                                type="button"
                                disabled={updateTariffMutation.isPending}
                                onClick={() => {
                                  updateTariffMutation.mutate({ id: t.id, isActive: !t.isActive });
                                }}
                                className="h-7 rounded-ctrl border border-border-strong bg-card px-2 text-[0.6875rem] font-semibold text-t2 hover:bg-sub"
                              >
                                {t.isActive ? 'Desactivar' : 'Activar'}
                              </button>
                              {t.code !== 'STORAGE_BASE' && t.code !== 'STORAGE_EXTRA_DAY' && (
                                <button
                                  type="button"
                                  disabled={deleteTariffMutation.isPending}
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        `¿Eliminar la tarifa "${t.name}" (${t.code})? No volverá a mostrarse en el tarifario.`,
                                      )
                                    ) {
                                      deleteTariffMutation.mutate(t.id);
                                    }
                                  }}
                                  title="Eliminar tarifa"
                                  aria-label={`Eliminar tarifa ${t.code}`}
                                  className="inline-flex size-7 items-center justify-center rounded-ctrl border border-border-strong bg-card text-t2 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:opacity-50 dark:hover:border-red-900/50 dark:hover:bg-red-950/30 dark:hover:text-red-300"
                                >
                                  <Trash2 className="h-3.5 w-3.5 shrink-0" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Balance Proyectado desglosado (RF-26) */}
      {balanceOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65">
          <div className="flex max-h-[88vh] w-full max-w-4xl flex-col gap-3 rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-t1">
                  Balance e Ingresos/Egresos Proyectados (No Contable)
                </h3>
                <p className="text-[0.6875rem] text-muted">
                  Montos esperados a recibir/pagar por contenedores en tránsito, en patio y
                  preliquidados.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {projectedBalanceQuery.data && (
                  <button
                    type="button"
                    onClick={() => {
                      if (projectedBalanceQuery.data) {
                        exportProjectedBalanceCsv(projectedBalanceQuery.data);
                      }
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 transition-colors hover:bg-sub"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Descargar CSV</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setBalanceOpen(false);
                  }}
                  className="rounded-ctrl p-1 text-t2 hover:bg-sub hover:text-t1"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {projectedBalanceQuery.isLoading ? (
              <TableSkeleton rows={5} columns={4} />
            ) : projectedBalanceQuery.isError ? (
              <div
                role="alert"
                className="rounded-ctrl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
              >
                {getErrorMessage(
                  projectedBalanceQuery.error,
                  'No se pudo cargar el balance proyectado.',
                )}
              </div>
            ) : projectedBalanceQuery.data ? (
              <div className="flex flex-1 flex-col gap-3 overflow-y-auto">
                <div className="grid grid-cols-2 gap-2 rounded-ctrl bg-sub p-3 text-xs sm:grid-cols-4">
                  <div>
                    <span className="block text-[0.625rem] text-muted">
                      Ingresos Esperados (USD)
                    </span>
                    <strong className="text-t1 tabular-nums">
                      {formatMoney(projectedBalanceQuery.data.projectedRevenueUsd, 'USD')}
                    </strong>
                    <span className="block text-[0.625rem] text-muted">
                      Tránsito/Patio:{' '}
                      {formatMoney(
                        projectedBalanceQuery.data.estimatedTransitAndYardRevenueUsd,
                        'USD',
                      )}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[0.625rem] text-muted">Egresos Terceros (USD)</span>
                    <strong className="text-t1 tabular-nums">
                      {formatMoney(projectedBalanceQuery.data.projectedExpenseUsd, 'USD')}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[0.625rem] text-muted">
                      Utilidad Estimada (USD)
                    </span>
                    <strong className="text-t1 tabular-nums">
                      {formatMoney(projectedBalanceQuery.data.projectedNetUsd, 'USD')}
                    </strong>
                    <span className="block text-[0.625rem] text-muted">
                      {formatMoney(projectedBalanceQuery.data.projectedNetVes, 'VES')}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[0.625rem] text-muted">Base Operativa</span>
                    <strong className="text-t1 tabular-nums">
                      {formatInt(projectedBalanceQuery.data.inTransitContainers)} trán. ·{' '}
                      {formatInt(projectedBalanceQuery.data.inYardContainers)} patio ·{' '}
                      {formatInt(projectedBalanceQuery.data.preliquidatedContainers)} preliq.
                    </strong>
                  </div>
                </div>

                {(
                  [
                    {
                      title: 'Desglose por Cliente (Consignatario)',
                      rows: projectedBalanceQuery.data.byConsignee,
                    },
                    {
                      title: 'Desglose por Agente Aduanal',
                      rows: projectedBalanceQuery.data.byCustomsAgent,
                    },
                    {
                      title: 'Desglose por Tipo de Servicio Prestado',
                      rows: projectedBalanceQuery.data.byServiceType,
                    },
                  ] as const
                ).map((section) => (
                  <div key={section.title}>
                    <h4 className="mb-1.5 text-xs font-semibold text-t1">{section.title}</h4>
                    <div className="overflow-x-auto rounded-ctrl border border-hairline">
                      <table className="w-full border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-hairline bg-sub/50 text-left text-[0.625rem] text-muted">
                            <th className="px-3 py-2">Concepto</th>
                            <th className="px-3 py-2 text-right">Contenedores</th>
                            <th className="px-3 py-2 text-right">Ingresos USD</th>
                            <th className="px-3 py-2 text-right">Egresos USD</th>
                            <th className="px-3 py-2 text-right">Utilidad Est. USD</th>
                          </tr>
                        </thead>
                        <tbody>
                          {section.rows.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="px-3 py-3 text-center text-muted">
                                Sin registros en esta categoría.
                              </td>
                            </tr>
                          ) : (
                            section.rows.map((row) => (
                              <tr
                                key={row.label}
                                className="border-b border-hairline last:border-b-0"
                              >
                                <td className="px-3 py-2 font-medium text-t1">{row.label}</td>
                                <td className="px-3 py-2 text-right tabular-nums text-t2">
                                  {formatInt(row.containersCount)}
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums text-t1">
                                  {formatMoney(row.projectedRevenueUsd, 'USD')}
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums text-t2">
                                  {formatMoney(row.projectedExpenseUsd, 'USD')}
                                </td>
                                <td className="px-3 py-2 text-right font-semibold tabular-nums text-t1">
                                  {formatMoney(row.projectedNetUsd, 'USD')}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted">
                Solo Administración, Gerencia y Directiva pueden consultar el Balance Proyectado.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
