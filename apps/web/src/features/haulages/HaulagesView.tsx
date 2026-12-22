import { Fragment, useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Calculator,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Container,
  DollarSign,
  Download,
  FileText,
  Navigation,
  Plus,
  Printer,
  Search,
  Truck,
  Warehouse,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  HAULAGE_STATUSES,
  type CarrierType,
  type ContainersPageContract,
  type ContainerStatus,
  type HaulageContract,
  type HaulageMilestone,
  type HaulageSettlementSummaryContract,
  type HaulagesPageContract,
  type HaulagesPageSummaryContract,
  type HaulageStatus,
  type PortContract,
} from '@almacen/contracts';
import { apiClient } from '@/shared/http/http-client';
import { KpiStrip } from '@/shared/ui/KpiStrip';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { Select } from '@/shared/ui/Select';
import { DatePicker } from '@/shared/ui/DatePicker';
import { TextMorph } from '@/shared/ui/TextMorph';
import { TextShimmerWave } from '@/shared/ui/TextShimmerWave';
import { TableSkeleton } from '@/shared/ui/Skeleton';
import { ApiProblemError, getErrorMessage } from '@/shared/http/api-problem-error';
import { formatInt, formatMoney } from '@/shared/format/number';
import { downloadCsvFile, printListDocument } from '@/shared/export/export-list';

const PAGE_SIZE = 10;

const CONTAINER_STATUS_LABELS: Record<ContainerStatus, string> = {
  ON_VESSEL: 'En Buque',
  AT_PORT: 'En Puerto',
  IN_HAULAGE: 'En Acarreo',
  IN_YARD: 'En Patio',
  IN_INSPECTION: 'En Reconocimiento',
  RELEASED: 'Liberado',
  WITHDRAWN: 'Retirado',
  LEGAL_ABANDONMENT: 'Abandono Legal',
  CANCELLED: 'Anulado',
};

const HAULAGE_STATUS_LABELS: Record<HaulageStatus, string> = {
  SCHEDULED: 'Programado',
  DEPARTED: '1. Salida',
  LOADED: '2. Carga',
  RETURNING: '3. Regreso',
  ARRIVED_AT_YARD: '4. En Patio',
};

const HAULAGE_STATUS_ICONS: Record<HaulageStatus, LucideIcon> = {
  SCHEDULED: Clock,
  DEPARTED: Navigation,
  LOADED: Container,
  RETURNING: Truck,
  ARRIVED_AT_YARD: Warehouse,
};

const STAGES: ReadonlyArray<{
  key: HaulageMilestone;
  label: string;
  field: keyof HaulageContract;
  icon: LucideIcon;
}> = [
  { key: 'DEPARTED', label: '1. Salida', field: 'departedAt', icon: Navigation },
  { key: 'LOADED', label: '2. Carga', field: 'loadedAt', icon: Container },
  { key: 'RETURNING', label: '3. Regreso', field: 'returningAt', icon: Truck },
  { key: 'ARRIVED_AT_YARD', label: '4. En Patio', field: 'arrivedAtYardAt', icon: Warehouse },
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
  const [reportOpen, setReportOpen] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  useEffect(() => {
    if (!confirmingId) return undefined;
    const timer = window.setTimeout(() => {
      setConfirmingId(null);
    }, 3500);
    return () => {
      window.clearTimeout(timer);
    };
  }, [confirmingId]);
  const [reportDate, setReportDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [createOpen, setCreateOpen] = useState(false);
  const [newContainerId, setNewContainerId] = useState('');
  const [newCarrierType, setNewCarrierType] = useState<CarrierType>('OWN');
  const [newCarrierName, setNewCarrierName] = useState('Flota Propia AGD');
  const [newTruckPlate, setNewTruckPlate] = useState('');
  const [newDriverName, setNewDriverName] = useState('');
  const [newOrigin, setNewOrigin] = useState('Bolipuertos — Puerto de La Guaira');
  const [customAgdOrigin, setCustomAgdOrigin] = useState('');
  const [newScheduledAt, setNewScheduledAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [newAgreedCostUsd, setNewAgreedCostUsd] = useState('0');

  const [settlementOpen, setSettlementOpen] = useState(false);
  const [settlementFrom, setSettlementFrom] = useState(() => {
    const d = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [settlementTo, setSettlementTo] = useState(() => new Date().toISOString().slice(0, 10));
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

  const dailyReportQuery = useQuery({
    queryKey: ['haulages', 'daily-report', reportDate],
    queryFn: ({ signal }) =>
      apiClient.get<HaulagesPageContract>(
        `/haulages?limit=100&date=${encodeURIComponent(reportDate)}`,
        signal,
      ),
    enabled: isAuthenticated && reportOpen,
    retry: false,
  });

  const containersSelectorQuery = useQuery({
    queryKey: ['containers', 'haulage-selector'],
    queryFn: ({ signal }) => apiClient.get<ContainersPageContract>('/containers?limit=100', signal),
    enabled: isAuthenticated && createOpen,
    retry: false,
  });

  const settlementQuery = useQuery({
    queryKey: ['haulages', 'settlement', settlementFrom, settlementTo],
    queryFn: ({ signal }) =>
      apiClient.get<HaulageSettlementSummaryContract>(
        `/haulages/settlement?fromDate=${encodeURIComponent(settlementFrom)}&toDate=${encodeURIComponent(settlementTo)}`,
        signal,
      ),
    enabled: isAuthenticated && settlementOpen,
    retry: false,
  });

  const portsQuery = useQuery({
    queryKey: ['ports'],
    queryFn: ({ signal }) => apiClient.get<PortContract[]>('/ports', signal),
    enabled: isAuthenticated && createOpen,
    staleTime: 60_000,
  });

  const activePorts = (portsQuery.data ?? []).filter((p) => p.isActive);

  const createHaulageMutation = useMutation({
    mutationFn: () =>
      apiClient.post<HaulageContract>('/haulages', {
        containerId: newContainerId,
        carrierType: newCarrierType,
        carrierName: newCarrierName.trim(),
        truckPlate: newTruckPlate.trim().toUpperCase(),
        driverName: newDriverName.trim(),
        origin:
          newOrigin === '__OTHER_AGD__' ? customAgdOrigin.trim() || 'Almacén Externo' : newOrigin,
        scheduledAt: new Date(newScheduledAt).toISOString(),
        agreedCostUsd: Number(newAgreedCostUsd) || 0,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['haulages'] });
      setCreateOpen(false);
      setNewContainerId('');
      setNewTruckPlate('');
      setNewDriverName('');
      setCustomAgdOrigin('');
      setNewAgreedCostUsd('0');
    },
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
    <div className="flex flex-col gap-4">
      {/* KPI Strip */}
      <KpiStrip
        items={[
          {
            id: 'active',
            label: 'Acarreos en Curso',
            icon: Truck,
            value: formatInt(activeCount),
            caption: 'Seguimiento por hitos',
            loading: haulagesQuery.isLoading && !summary,
          },
          {
            id: 'own',
            label: 'Flota Propia',
            icon: Warehouse,
            value: formatInt(ownCount),
            caption: 'Gandolas internas AGD',
            loading: haulagesQuery.isLoading && !summary,
          },
          {
            id: 'third-party',
            label: 'Transportistas Terceros',
            icon: Building2,
            value: formatInt(thirdPartyCount),
            caption: 'Viajes registrados',
            loading: haulagesQuery.isLoading && !summary,
          },
          {
            id: 'third-party-usd',
            label: 'Corte Terceros (USD)',
            icon: DollarSign,
            value: formatMoney(thirdPartyUsd, 'USD', { decimals: 0 }),
            caption: 'Corte semanal de transportistas',
            loading: haulagesQuery.isLoading && !summary,
          },
        ]}
      />

      {/* Stepper de 4 hitos estilo prototipo-almacen-logistico.html (.truck-row / .stages) */}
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
                }}
                placeholder="Buscar siglas, placa, chofer o transportista..."
                className="h-8 w-full rounded-ctrl border border-border-strong bg-canvas pr-3 pl-8 text-xs text-t1 placeholder:text-t3 focus:border-t1 sm:min-w-64"
              />
            </div>

            <SegmentedControl
              ariaLabel="Filtrar acarreos por tipo de flota"
              value={carrierFilter}
              onChange={(val) => {
                setCarrierFilter(val);
                setCursorStack([]);
              }}
              options={[
                { value: 'ALL', label: 'Todos' },
                { value: 'OWN', label: 'Flota Propia' },
                { value: 'THIRD_PARTY', label: 'Terceros' },
              ]}
            />

            <Select
              aria-label="Filtrar acarreos por estatus"
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val as HaulageStatus | 'ALL');
                setCursorStack([]);
              }}
              options={[
                { value: 'ALL', label: 'Todos los estatus' },
                ...HAULAGE_STATUSES.map((st) => ({
                  value: st,
                  label: HAULAGE_STATUS_LABELS[st],
                })),
              ]}
              className="h-8 rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs font-medium text-t1 hover:bg-sub/60"
            />

            <Select
              aria-label="Ordenar acarreos por fecha"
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!isAuthenticated}
              onClick={() => {
                setSettlementOpen(true);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-3 text-xs font-semibold text-t1 transition-colors hover:bg-sub disabled:opacity-50"
            >
              <Calculator className="h-3.5 w-3.5" />
              <span>Corte / Liquidación</span>
            </button>
            <button
              type="button"
              disabled={!isAuthenticated}
              onClick={() => {
                setReportOpen(true);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-3 text-xs font-semibold text-t1 transition-colors hover:bg-sub disabled:opacity-50"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Reporte Diario</span>
            </button>
            <button
              type="button"
              disabled={!isAuthenticated}
              onClick={() => {
                setCreateOpen(true);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-t1 bg-t1 px-3 text-xs font-semibold text-card transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nuevo Acarreo</span>
            </button>
          </div>
        </div>

        {advanceMutation.isError && (
          <div
            role="alert"
            className="mb-3 flex items-center justify-between gap-2 rounded-ctrl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
          >
            <span>
              {getErrorMessage(advanceMutation.error, 'No se pudo actualizar el hito del acarreo.')}
            </span>
            <button
              type="button"
              onClick={() => {
                advanceMutation.reset();
              }}
              className="rounded-ctrl border border-red-400/60 bg-card px-2 py-0.5 text-[0.6875rem] font-semibold text-t1 hover:bg-sub"
            >
              Cerrar
            </button>
          </div>
        )}

        {!isAuthenticated ? (
          <div className="rounded-ctrl bg-sub px-3 py-4 text-center text-xs text-t2">
            Inicia sesión en el Panel General para gestionar acarreos y registrar hitos.
          </div>
        ) : haulagesQuery.isLoading || haulagesQuery.isPlaceholderData ? (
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
          <div className="-mx-5 flex flex-col">
            <div className="hidden border-y border-hairline bg-sub/48 px-5 py-2.5 text-[0.6875rem] font-semibold text-t2 lg:grid lg:grid-cols-[minmax(160px,200px)_minmax(0,1fr)_128px] lg:gap-3 xl:gap-4">
              <span>Unidad / Flota</span>
              <span>Progreso de Hitos</span>
              <span className="text-center">Acción</span>
            </div>
            {items.map((h) => {
              const nextMilestone = NEXT_STAGE[h.status];
              const isConfirming = confirmingId === h.id;
              return (
                <div
                  key={h.id}
                  className="relative grid grid-cols-1 items-center gap-3 px-5 py-3.5 transition-colors after:pointer-events-none after:absolute after:inset-x-5 after:bottom-0 after:h-0 after:border-b after:border-hairline last:after:hidden hover:bg-sub/40 lg:grid-cols-[minmax(160px,200px)_minmax(0,1fr)_128px] xl:gap-4"
                >
                  <div className="min-w-0">
                    <strong className="block truncate text-xs font-semibold text-t1">
                      {h.containerSiglas}
                    </strong>
                    <span className="block truncate text-[0.65625rem] text-muted">
                      {h.truckPlate} · {h.driverName}
                    </span>
                    <span className="mt-1 inline-flex max-w-full truncate rounded-chip bg-sub px-2 py-0.5 text-[0.625rem] font-semibold text-t2">
                      {h.carrierType === 'OWN' ? 'Propio' : h.carrierName} ·{' '}
                      {h.origin === 'OTHER_AGD' ? 'Otro AGD' : 'Bolipuertos'}
                    </span>
                  </div>

                  <div className="grid min-w-0 grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-0">
                    {STAGES.map((stage, idx) => {
                      const timestamp = h[stage.field] as string | null;
                      const isCurr = h.status === stage.key;
                      const isDone = Boolean(timestamp) && !isCurr;
                      const StageIcon = stage.icon;
                      return (
                        <Fragment key={stage.key}>
                          <div
                            aria-current={isCurr ? 'step' : undefined}
                            className={`flex min-w-0 flex-1 items-center gap-1.5 rounded-ctrl border px-2 py-2 text-[0.625rem] transition-colors xl:gap-2 xl:px-2.5 ${
                              isCurr
                                ? 'border-t1 bg-t1 text-sub'
                                : isDone
                                  ? 'border-border-strong bg-sub text-t2'
                                  : 'border-hairline bg-canvas text-muted'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className="flex h-4 w-4 shrink-0 items-center justify-center"
                            >
                              {isCurr ? (
                                <StageIcon className="h-3.5 w-3.5 text-card" strokeWidth={2} />
                              ) : isDone ? (
                                <Check className="h-3.5 w-3.5 text-t2" strokeWidth={2.25} />
                              ) : (
                                <span className="h-1.5 w-1.5 rounded-full bg-t4" />
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <strong
                                className={`mb-0.5 block truncate text-[0.65625rem] ${
                                  isCurr ? 'text-card' : isDone ? 'text-t1' : 'text-t2'
                                }`}
                              >
                                {stage.label}
                              </strong>
                              <span className="block truncate tabular-nums">
                                {formatHour(timestamp)}
                              </span>
                            </div>
                          </div>
                          {idx < STAGES.length - 1 && (
                            <div
                              aria-hidden="true"
                              className={`hidden h-0 w-2.5 shrink-0 border-t-2 transition-colors sm:block xl:w-4 ${
                                h.status === STAGES[idx + 1].key
                                  ? 'border-accent'
                                  : isDone
                                    ? 'border-border-strong/60'
                                    : 'border-hairline'
                              }`}
                            />
                          )}
                        </Fragment>
                      );
                    })}
                  </div>

                  <div className="flex min-w-0 justify-start lg:justify-center">
                    {nextMilestone ? (
                      <button
                        type="button"
                        disabled={advanceMutation.isPending}
                        onBlur={() => {
                          if (isConfirming) setConfirmingId(null);
                        }}
                        onClick={() => {
                          if (!isConfirming) {
                            setConfirmingId(h.id);
                            return;
                          }
                          setConfirmingId(null);
                          advanceMutation.mutate({ haulageId: h.id, milestone: nextMilestone });
                        }}
                        className={`inline-flex h-9 w-full max-w-30 shrink-0 cursor-pointer items-center justify-center rounded-ctrl border px-2.5 text-[0.6875rem] font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-t1 disabled:opacity-50 ${
                          isConfirming
                            ? 'confirm-nudge border-border-strong bg-card text-t1 hover:bg-sub'
                            : 'border-t1 bg-t1 text-card hover:opacity-90'
                        }`}
                      >
                        {advanceMutation.isPending &&
                        advanceMutation.variables?.haulageId === h.id ? (
                          <TextShimmerWave className="font-mono text-[0.65625rem]" duration={0.9}>
                            Avanzando...
                          </TextShimmerWave>
                        ) : (
                          <TextMorph>{isConfirming ? '¿Proceder?' : 'Avanzar Hito'}</TextMorph>
                        )}
                      </button>
                    ) : (
                      <span className="inline-flex h-9 w-full max-w-30 shrink-0 items-center justify-center gap-1 rounded-ctrl border border-hairline bg-sub px-2.5 text-[0.6875rem] font-semibold text-t2">
                        <Check
                          className="h-3.5 w-3.5 shrink-0"
                          strokeWidth={2.25}
                          aria-hidden="true"
                        />
                        <span className="truncate">Completado</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {isAuthenticated && items.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-[0.6875rem] text-muted">
            <span className="tabular-nums">
              Mostrando <strong className="text-t1">{rangeStart}</strong> a{' '}
              <strong className="text-t1">{rangeEnd}</strong> de{' '}
              <strong className="text-t1">{formatInt(totalCount)}</strong> · Página{' '}
              <strong className="text-t1">{pageNumber}</strong>
              {haulagesQuery.isFetching ? ' · Actualizando…' : ''}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={cursorStack.length === 0 || haulagesQuery.isFetching}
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
                disabled={!page?.hasMore || !page.nextCursor || haulagesQuery.isFetching}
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
      {/* Modal Reporte Diario de Acarreos (RF-18) */}
      {reportOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65"
        >
          <div className="flex max-h-[86vh] w-full max-w-4xl flex-col gap-3 rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-t1">Reporte Diario de Acarreos</h3>
                <p className="text-[0.6875rem] text-muted">
                  Traslados ejecutados en la jornada seleccionada (hora Venezuela).
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar reporte diario"
                onClick={() => {
                  setReportOpen(false);
                }}
                className="rounded-ctrl p-1 text-muted hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <label
                  className="text-[0.6875rem] font-semibold text-t2"
                  htmlFor="haulage-report-date"
                >
                  Fecha de jornada:
                </label>
                <DatePicker
                  id="haulage-report-date"
                  aria-label="Fecha de jornada"
                  value={reportDate}
                  onChange={setReportDate}
                  className="h-8 min-w-36 rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1 hover:bg-sub/60"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={(dailyReportQuery.data?.items ?? []).length === 0}
                  onClick={() => {
                    const reportItems = dailyReportQuery.data?.items ?? [];
                    downloadCsvFile(
                      `reporte-diario-acarreos-${reportDate}.csv`,
                      [
                        'Contenedor',
                        'Tipo Flota',
                        'Transportista',
                        'Placa',
                        'Chofer',
                        'Costo USD',
                        'Estatus',
                      ],
                      reportItems.map((h) => [
                        h.containerSiglas,
                        h.carrierType === 'OWN' ? 'Flota Propia' : 'Tercero',
                        h.carrierName,
                        h.truckPlate,
                        h.driverName,
                        h.agreedCostUsd,
                        HAULAGE_STATUS_LABELS[h.status],
                      ]),
                    );
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-3 text-[0.6875rem] font-semibold text-t1 hover:bg-sub disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  disabled={(dailyReportQuery.data?.items ?? []).length === 0}
                  onClick={() => {
                    const reportItems = dailyReportQuery.data?.items ?? [];
                    const repSummary = dailyReportQuery.data?.summary;
                    printListDocument({
                      title: 'Reporte Diario de Acarreos',
                      subtitle: `Jornada: ${reportDate}`,
                      meta: [
                        {
                          label: 'Total Traslados',
                          value: formatInt(repSummary?.total ?? reportItems.length),
                        },
                        { label: 'Flota Propia', value: formatInt(repSummary?.own ?? 0) },
                        { label: 'Terceros', value: formatInt(repSummary?.thirdParty ?? 0) },
                        {
                          label: 'Corte Terceros USD',
                          value: formatMoney(repSummary?.thirdPartyUsd ?? 0, 'USD'),
                        },
                      ],
                      headers: [
                        '#',
                        'Contenedor',
                        'Flota / Transportista',
                        'Placa / Chofer',
                        'Costo USD',
                        'Estatus',
                      ],
                      rows: reportItems.map((h, idx) => [
                        idx + 1,
                        h.containerSiglas,
                        h.carrierType === 'OWN' ? 'Flota Propia' : h.carrierName,
                        `${h.truckPlate} · ${h.driverName}`,
                        formatMoney(h.agreedCostUsd, 'USD'),
                        HAULAGE_STATUS_LABELS[h.status],
                      ]),
                    });
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-ctrl border border-t1 bg-t1 px-3 text-[0.6875rem] font-semibold text-card hover:opacity-90 disabled:opacity-40"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Imprimir Reporte</span>
                </button>
              </div>
            </div>

            {dailyReportQuery.data?.summary && (
              <div className="grid grid-cols-2 gap-2 rounded-ctrl bg-sub p-2.5 text-xs sm:grid-cols-4">
                <div>
                  <span className="block text-[0.625rem] text-muted">Total jornada</span>
                  <strong className="text-t1 tabular-nums">
                    {formatInt(dailyReportQuery.data.summary.total)}
                  </strong>
                </div>
                <div>
                  <span className="block text-[0.625rem] text-muted">Flota Propia</span>
                  <strong className="text-t1 tabular-nums">
                    {formatInt(dailyReportQuery.data.summary.own)}
                  </strong>
                </div>
                <div>
                  <span className="block text-[0.625rem] text-muted">Terceros</span>
                  <strong className="text-t1 tabular-nums">
                    {formatInt(dailyReportQuery.data.summary.thirdParty)}
                  </strong>
                </div>
                <div>
                  <span className="block text-[0.625rem] text-muted">Monto Terceros</span>
                  <strong className="text-t1 tabular-nums">
                    {formatMoney(dailyReportQuery.data.summary.thirdPartyUsd, 'USD')}
                  </strong>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto rounded-ctrl border border-hairline">
              {dailyReportQuery.isLoading ? (
                <div className="p-3">
                  <TableSkeleton rows={5} columns={5} />
                </div>
              ) : dailyReportQuery.isError ? (
                <div
                  role="alert"
                  className="m-3 rounded-ctrl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
                >
                  {getErrorMessage(
                    dailyReportQuery.error,
                    'No se pudo cargar el reporte diario de acarreos.',
                  )}
                </div>
              ) : (dailyReportQuery.data?.items ?? []).length === 0 ? (
                <div className="p-6 text-center text-xs text-muted">
                  No hay acarreos registrados para la fecha {reportDate}.
                </div>
              ) : (
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-hairline bg-sub/50 text-left text-[0.625rem] font-semibold text-muted">
                      <th className="px-3 py-2">Contenedor</th>
                      <th className="px-3 py-2">Flota / Transportista</th>
                      <th className="px-3 py-2">Placa / Chofer</th>
                      <th className="px-3 py-2 text-right">Costo USD</th>
                      <th className="px-3 py-2">Estatus</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(dailyReportQuery.data?.items ?? []).map((h) => {
                      const StatusIcon = HAULAGE_STATUS_ICONS[h.status];
                      return (
                        <tr
                          key={h.id}
                          className="border-b border-hairline last:border-b-0 hover:bg-sub/40"
                        >
                          <td className="px-3 py-2 font-semibold text-t1">{h.containerSiglas}</td>
                          <td className="px-3 py-2 text-t2">
                            {h.carrierType === 'OWN' ? 'Flota Propia' : h.carrierName}
                          </td>
                          <td className="px-3 py-2 text-t2">
                            {h.truckPlate} · {h.driverName}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-t1">
                            {formatMoney(h.agreedCostUsd, 'USD')}
                          </td>
                          <td className="px-3 py-2">
                            <span className="inline-flex items-center gap-1 rounded-chip bg-sub px-2 py-0.5 text-[0.625rem] font-semibold text-t2">
                              <StatusIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>{HAULAGE_STATUS_LABELS[h.status]}</span>
                            </span>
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

      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Asignar Nuevo Acarreo"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65"
        >
          <div className="w-full max-w-lg rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-t1">Asignar Nuevo Acarreo</h3>
              <button
                type="button"
                aria-label="Cerrar modal"
                onClick={() => {
                  setCreateOpen(false);
                }}
                className="rounded-ctrl p-1 text-muted hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Contenedor
                </label>
                <Select
                  aria-label="Contenedor"
                  value={newContainerId}
                  onChange={setNewContainerId}
                  placeholder="Selecciona contenedor..."
                  options={(containersSelectorQuery.data?.items ?? []).map((c) => ({
                    value: c.id,
                    label: `${c.siglas} (${CONTAINER_STATUS_LABELS[c.status]})`,
                  }))}
                  className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                />
              </div>

              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Tipo de Chofer / Flota
                </label>
                <Select
                  aria-label="Tipo de Chofer o Flota"
                  value={newCarrierType}
                  onChange={(val) => {
                    const next = val as CarrierType;
                    setNewCarrierType(next);
                    if (next === 'OWN') setNewCarrierName('Flota Propia AGD');
                  }}
                  options={[
                    { value: 'OWN', label: 'Propio' },
                    { value: 'THIRD_PARTY', label: 'Tercero' },
                  ]}
                  className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                />
              </div>

              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">Origen</label>
                <Select
                  aria-label="Origen"
                  value={newOrigin}
                  onChange={setNewOrigin}
                  options={[
                    ...(activePorts.length > 0
                      ? activePorts.map((p) => ({
                          value: p.name,
                          label: p.city ? `${p.name} (${p.city})` : p.name,
                        }))
                      : [
                          {
                            value: 'Bolipuertos — Puerto de La Guaira',
                            label: 'Bolipuertos — Puerto de La Guaira',
                          },
                        ]),
                    { value: '__OTHER_AGD__', label: 'Almacén Externo (especificar nombre)' },
                  ]}
                  className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                />
              </div>

              {newOrigin === '__OTHER_AGD__' && (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                    Nombre del Almacén Externo
                  </label>
                  <input
                    required
                    value={customAgdOrigin}
                    onChange={(e) => {
                      setCustomAgdOrigin(e.target.value);
                    }}
                    placeholder="Ej. AGD Gonavi, Ocean Caribbean..."
                    className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Transportista / Línea
                </label>
                <input
                  type="text"
                  value={newCarrierName}
                  onChange={(e) => {
                    setNewCarrierName(e.target.value);
                  }}
                  className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                />
              </div>

              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Placa Gandola
                </label>
                <input
                  type="text"
                  value={newTruckPlate}
                  onChange={(e) => {
                    setNewTruckPlate(e.target.value);
                  }}
                  placeholder="A12BC34"
                  className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                />
              </div>

              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">Chofer</label>
                <input
                  type="text"
                  value={newDriverName}
                  onChange={(e) => {
                    setNewDriverName(e.target.value);
                  }}
                  placeholder="Nombre y apellido"
                  className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                />
              </div>

              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Fecha y Hora Programada
                </label>
                <DatePicker
                  aria-label="Fecha y Hora Programada"
                  value={newScheduledAt}
                  onChange={setNewScheduledAt}
                  includeTime
                  className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1 hover:bg-sub/60"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Tarifa / Pago Acordado (USD)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={newAgreedCostUsd}
                  onChange={(e) => {
                    setNewAgreedCostUsd(e.target.value);
                  }}
                  className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                />
              </div>
            </div>

            {createHaulageMutation.isError && (
              <div className="mt-3 rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-xs text-t1">
                {createHaulageMutation.error instanceof ApiProblemError
                  ? createHaulageMutation.error.detail
                  : 'No se pudo registrar el acarreo.'}
              </div>
            )}

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCreateOpen(false);
                }}
                className="h-8 rounded-ctrl border border-border-strong px-3 text-xs font-semibold text-t2 hover:bg-sub"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={
                  createHaulageMutation.isPending ||
                  !newContainerId ||
                  !newTruckPlate.trim() ||
                  !newDriverName.trim()
                }
                onClick={() => {
                  createHaulageMutation.mutate();
                }}
                className="h-8 rounded-ctrl border border-t1 bg-t1 px-4 text-xs font-semibold text-card hover:opacity-90 disabled:opacity-50"
              >
                {createHaulageMutation.isPending ? 'Guardando...' : 'Registrar Acarreo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {settlementOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Liquidación de Acarreos"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65"
        >
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-t1">
                  Liquidación de Acarreos: Propios y Corte Semanal Terceros
                </h3>
                <p className="text-[0.6875rem] text-muted">
                  Acarreos finalizados (llegados a patio) en el rango seleccionado.
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar liquidación de acarreos"
                onClick={() => {
                  setSettlementOpen(false);
                }}
                className="rounded-ctrl p-1 text-muted hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-3 flex flex-wrap items-end gap-2">
              <div>
                <label className="mb-1 block text-[0.625rem] font-semibold text-muted">Desde</label>
                <DatePicker
                  aria-label="Desde"
                  value={settlementFrom}
                  onChange={setSettlementFrom}
                  className="h-8 min-w-34 rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1 hover:bg-sub/60"
                />
              </div>
              <div>
                <label className="mb-1 block text-[0.625rem] font-semibold text-muted">Hasta</label>
                <DatePicker
                  aria-label="Hasta"
                  value={settlementTo}
                  onChange={setSettlementTo}
                  className="h-8 min-w-34 rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1 hover:bg-sub/60"
                />
              </div>
            </div>

            {settlementQuery.isLoading ? (
              <TableSkeleton rows={4} columns={4} />
            ) : settlementQuery.isError ? (
              <div
                role="alert"
                className="rounded-ctrl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
              >
                {getErrorMessage(
                  settlementQuery.error,
                  'No se pudo cargar la liquidación de acarreos.',
                )}
              </div>
            ) : settlementQuery.data ? (
              <div className="flex flex-1 flex-col gap-3 overflow-y-auto">
                <div className="grid grid-cols-2 gap-2 rounded-ctrl bg-sub p-3 text-xs sm:grid-cols-4">
                  <div>
                    <span className="block text-[0.625rem] text-muted">Viajes Propios</span>
                    <strong className="text-t1 tabular-nums">
                      {formatInt(settlementQuery.data.ownTotalTrips)}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[0.625rem] text-muted">Pago Choferes Propios</span>
                    <strong className="text-t1 tabular-nums">
                      {formatMoney(settlementQuery.data.ownTotalUsd, 'USD')}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[0.625rem] text-muted">Viajes Terceros</span>
                    <strong className="text-t1 tabular-nums">
                      {formatInt(settlementQuery.data.thirdPartyTotalTrips)}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[0.625rem] text-muted">Corte Semanal Terceros</span>
                    <strong className="text-t1 tabular-nums">
                      {formatMoney(settlementQuery.data.thirdPartyTotalUsd, 'USD')}
                    </strong>
                  </div>
                </div>

                <div>
                  <h4 className="mb-1.5 text-xs font-semibold text-t1">
                    Choferes Propios (por acarreo finalizado)
                  </h4>
                  <div className="overflow-x-auto rounded-ctrl border border-hairline">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-hairline bg-sub/50 text-left text-[0.625rem] text-muted">
                          <th className="px-3 py-2">Chofer</th>
                          <th className="px-3 py-2">Flota</th>
                          <th className="px-3 py-2 text-right">Acarreos</th>
                          <th className="px-3 py-2 text-right">Total a Pagar (USD)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {settlementQuery.data.ownByDriver.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-3 py-4 text-center text-muted">
                              Sin acarreos propios finalizados en este período.
                            </td>
                          </tr>
                        ) : (
                          settlementQuery.data.ownByDriver.map((row) => (
                            <tr
                              key={`${row.carrierName}-${row.driverName ?? ''}`}
                              className="border-b border-hairline last:border-b-0"
                            >
                              <td className="px-3 py-2 font-semibold text-t1">
                                {row.driverName ?? '—'}
                              </td>
                              <td className="px-3 py-2 text-t2">{row.carrierName}</td>
                              <td className="px-3 py-2 text-right tabular-nums text-t1">
                                {formatInt(row.completedTrips)}
                              </td>
                              <td className="px-3 py-2 text-right font-semibold tabular-nums text-t1">
                                {formatMoney(row.totalUsd, 'USD')}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h4 className="mb-1.5 text-xs font-semibold text-t1">
                    Transportistas Terceros (corte semanal)
                  </h4>
                  <div className="overflow-x-auto rounded-ctrl border border-hairline">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-hairline bg-sub/50 text-left text-[0.625rem] text-muted">
                          <th className="px-3 py-2">Transportista</th>
                          <th className="px-3 py-2 text-right">Acarreos</th>
                          <th className="px-3 py-2 text-right">Corte Semanal (USD)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {settlementQuery.data.thirdPartyByCarrier.length === 0 ? (
                          <tr>
                            <td colSpan={3} className="px-3 py-4 text-center text-muted">
                              Sin acarreos de terceros finalizados en este período.
                            </td>
                          </tr>
                        ) : (
                          settlementQuery.data.thirdPartyByCarrier.map((row) => (
                            <tr
                              key={row.carrierName}
                              className="border-b border-hairline last:border-b-0"
                            >
                              <td className="px-3 py-2 font-semibold text-t1">{row.carrierName}</td>
                              <td className="px-3 py-2 text-right tabular-nums text-t1">
                                {formatInt(row.completedTrips)}
                              </td>
                              <td className="px-3 py-2 text-right font-semibold tabular-nums text-t1">
                                {formatMoney(row.totalUsd, 'USD')}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
