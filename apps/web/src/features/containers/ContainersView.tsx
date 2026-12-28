import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Container,
  DollarSign,
  FileCheck2,
  LogOut,
  Plus,
  Printer,
  Search,
  Settings2,
  ShieldAlert,
  CheckCircle2,
  TriangleAlert,
  X,
} from 'lucide-react';
import {
  CONTAINER_STATUSES,
  CUSTOMS_CHANNELS,
  type ContainerAccruedChargesContract,
  type ContainerContract,
  type ContainersPageContract,
  type ContainerStatus,
  type CustomsChannel,
  type ExpedientesPageContract,
} from '@almacen/contracts';
import { apiClient } from '@/shared/http/http-client';
import { KpiStrip } from '@/shared/ui/KpiStrip';
import { Select } from '@/shared/ui/Select';
import { TableSkeleton } from '@/shared/ui/Skeleton';
import { ApiProblemError, getErrorMessage } from '@/shared/http/api-problem-error';
import { formatInt, formatMoney } from '@/shared/format/number';
import { openOfficialPdf } from '@/shared/http/open-official-pdf';

const CHANNEL_META: Record<CustomsChannel, { label: string; badge: string; dot: string }> = {
  GREEN: {
    label: 'Verde',
    badge:
      'bg-channel-green/22 text-[#14532d] hover:bg-channel-green/30 dark:bg-channel-green/14 dark:text-[#6ee7a0] dark:hover:bg-channel-green/22',
    dot: 'bg-channel-green',
  },
  YELLOW: {
    label: 'Amarillo',
    badge:
      'bg-channel-yellow/26 text-[#783f04] hover:bg-channel-yellow/34 dark:bg-channel-yellow/14 dark:text-[#f8c66c] dark:hover:bg-channel-yellow/22',
    dot: 'bg-channel-yellow',
  },
  RED: {
    label: 'Rojo',
    badge:
      'bg-channel-red/20 text-[#991b1b] hover:bg-channel-red/28 dark:bg-channel-red/16 dark:text-[#fca5a5] dark:hover:bg-channel-red/24',
    dot: 'bg-channel-red',
  },
};

const STATUS_LABELS: Record<ContainerStatus, string> = {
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

const receiveSchema = z.object({
  observedSiglas: z.string().trim().min(4, 'Las siglas observadas son obligatorias.'),
  observedSealCode: z.string().trim().min(3, 'El precinto físico es obligatorio.'),
  notes: z.string().trim().max(300).optional(),
});

type ReceiveFormValues = z.infer<typeof receiveSchema>;

const registerContainerSchema = z.object({
  expedienteId: z.uuid('Selecciona un expediente válido.'),
  siglas: z.string().trim().min(4, 'Las siglas del contenedor son obligatorias (ej. CMAU1234567).'),
  merchandiseType: z.string().trim().min(2, 'Indica el tipo de mercancía.').max(120),
  expectedSealCode: z.string().trim().min(3, 'El precinto de origen es obligatorio.'),
});

type RegisterContainerFormValues = z.infer<typeof registerContainerSchema>;

const PAGE_SIZE = 10;

export function ContainersView({
  isAuthenticated,
  isCustomsAgent = false,
  canAdminContainers = !isCustomsAgent,
}: {
  isAuthenticated: boolean;
  isCustomsAgent?: boolean;
  canAdminContainers?: boolean;
}) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ContainerStatus | 'ALL'>('ALL');
  const [channelFilter, setChannelFilter] = useState<CustomsChannel | 'NONE' | 'ALL'>('ALL');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const [receivingContainer, setReceivingContainer] = useState<ContainerContract | null>(null);
  const [channelBlockModal, setChannelBlockModal] = useState<{
    container: ContainerContract;
    reason: string;
    canReceiveNow: boolean;
  } | null>(null);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [chargesContainer, setChargesContainer] = useState<ContainerContract | null>(null);
  const [manageContainer, setManageContainer] = useState<ContainerContract | null>(null);
  const [bolipuertosRef, setBolipuertosRef] = useState('');
  const [siduneaRefInput, setSiduneaRefInput] = useState('');
  const [planilla84Input, setPlanilla84Input] = useState('');
  const [siduneaExitPassInput, setSiduneaExitPassInput] = useState('');
  const [internalExitPassInput, setInternalExitPassInput] = useState('');
  const [reassignExpedienteId, setReassignExpedienteId] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => {
      clearTimeout(timer);
    };
  }, [search]);

  const currentCursor = cursorStack.at(-1);

  const expedientesQuery = useQuery({
    queryKey: ['expedientes', 'selector'],
    queryFn: ({ signal }) =>
      apiClient.get<ExpedientesPageContract>('/expedientes?limit=100', signal),
    enabled: isAuthenticated && (showRegisterModal || Boolean(manageContainer)),
    retry: false,
  });

  const accruedChargesQuery = useQuery({
    queryKey: ['containers', 'accrued-charges', chargesContainer?.id],
    queryFn: ({ signal }) =>
      apiClient.get<ContainerAccruedChargesContract>(
        `/containers/${chargesContainer?.id ?? ''}/accrued-charges`,
        signal,
      ),
    enabled: isAuthenticated && Boolean(chargesContainer),
    retry: false,
  });

  const registerForm = useForm<RegisterContainerFormValues>({
    resolver: zodResolver(registerContainerSchema),
    defaultValues: {
      expedienteId: '',
      siglas: '',
      merchandiseType: 'GENERAL',
      expectedSealCode: '',
    },
  });

  const bolipuertosMutation = useMutation({
    mutationFn: (payload: { containerId: string; paymentReference: string }) =>
      apiClient.request<ContainerContract>(
        `/containers/${payload.containerId}/bolipuertos-payment`,
        { method: 'PATCH', body: { paymentReference: payload.paymentReference } },
      ),
    onSuccess: (updated) => {
      setActionError(null);
      setManageContainer(updated);
      setBolipuertosRef('');
      void qc.invalidateQueries({ queryKey: ['containers'] });
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiProblemError ? err.detail : 'No se pudo confirmar el pago Bolipuertos.',
      );
    },
  });

  const siduneaMutation = useMutation({
    mutationFn: (payload: { containerId: string; siduneaReference: string }) =>
      apiClient.request<ContainerContract>(
        `/containers/${payload.containerId}/sidunea-relocation`,
        { method: 'PATCH', body: { siduneaReference: payload.siduneaReference } },
      ),
    onSuccess: (updated) => {
      setActionError(null);
      setManageContainer(updated);
      setSiduneaRefInput('');
      void qc.invalidateQueries({ queryKey: ['containers'] });
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiProblemError
          ? err.detail
          : 'No se pudo registrar la relocalización SIDUNEA.',
      );
    },
  });

  const exitPassMutation = useMutation({
    mutationFn: (payload: {
      containerId: string;
      planilla84Number: string;
      siduneaExitPassNumber?: string;
      exitPassNumber: string;
    }) =>
      apiClient.post<ContainerContract>(
        `/containers/${payload.containerId}/exit-pass`,
        {
          planilla84Number: payload.planilla84Number,
          ...(payload.siduneaExitPassNumber
            ? { siduneaExitPassNumber: payload.siduneaExitPassNumber }
            : {}),
          exitPassNumber: payload.exitPassNumber,
        },
        { idempotencyKey: crypto.randomUUID() },
      ),
    onSuccess: (updated) => {
      setActionError(null);
      setManageContainer(updated);
      setPlanilla84Input('');
      setSiduneaExitPassInput('');
      setInternalExitPassInput('');
      void qc.invalidateQueries({ queryKey: ['containers'] });
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiProblemError ? err.detail : 'No se pudo emitir el Pase de Salida.',
      );
    },
  });

  const withdrawMutation = useMutation({
    mutationFn: (containerId: string) =>
      apiClient.post<ContainerContract>(
        `/containers/${containerId}/withdraw`,
        {},
        { idempotencyKey: crypto.randomUUID() },
      ),
    onSuccess: (updated) => {
      setActionError(null);
      if (manageContainer?.id === updated.id) setManageContainer(updated);
      void qc.invalidateQueries({ queryKey: ['containers'] });
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiProblemError ? err.detail : 'No se pudo registrar el retiro definitivo.',
      );
    },
  });

  const reassignMutation = useMutation({
    mutationFn: (payload: { containerId: string; targetExpedienteId: string }) =>
      apiClient.request<ContainerContract>(`/containers/${payload.containerId}/reassign`, {
        method: 'PATCH',
        body: { targetExpedienteId: payload.targetExpedienteId },
      }),
    onSuccess: (updated) => {
      setActionError(null);
      setManageContainer(updated);
      setReassignExpedienteId('');
      void qc.invalidateQueries({ queryKey: ['containers'] });
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiProblemError ? err.detail : 'No se pudo reasignar el contenedor.',
      );
    },
  });

  const cancelContainerMutation = useMutation({
    mutationFn: (payload: { containerId: string; reason: string }) =>
      apiClient.request<ContainerContract>(`/containers/${payload.containerId}/cancel`, {
        method: 'PATCH',
        body: { reason: payload.reason },
      }),
    onSuccess: (updated) => {
      setActionError(null);
      setManageContainer(updated);
      setCancelReason('');
      void qc.invalidateQueries({ queryKey: ['containers'] });
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiProblemError ? err.detail : 'No se pudo anular el contenedor.',
      );
    },
  });

  const registerMutation = useMutation({
    mutationFn: (body: RegisterContainerFormValues) =>
      apiClient.post<ContainerContract>('/containers', body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['containers'] });
      setShowRegisterModal(false);
      registerForm.reset();
    },
  });

  const channelMutation = useMutation({
    mutationFn: (payload: { container: ContainerContract; channel: CustomsChannel }) =>
      apiClient.request<ContainerContract>(`/customs-channel/containers/${payload.container.id}`, {
        method: 'PATCH',
        body: { channel: payload.channel },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['containers'] });
    },
    onError: (err, payload) => {
      const canReceiveNow =
        payload.container.status === 'ON_VESSEL' ||
        payload.container.status === 'AT_PORT' ||
        payload.container.status === 'IN_HAULAGE';
      setChannelBlockModal({
        container: payload.container,
        reason:
          err instanceof ApiProblemError
            ? err.detail
            : 'No se pudo cambiar el semáforo aduanal de este contenedor.',
        canReceiveNow,
      });
    },
  });

  const containersQuery = useQuery({
    queryKey: [
      'containers',
      statusFilter,
      channelFilter,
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
      if (channelFilter !== 'ALL') params.set('customsChannel', channelFilter);
      if (debouncedSearch) params.set('search', debouncedSearch);
      return apiClient.get<ContainersPageContract>(`/containers?${params.toString()}`, signal);
    },
    enabled: isAuthenticated,
    retry: false,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ReceiveFormValues>({
    resolver: zodResolver(receiveSchema),
  });

  const receiveMutation = useMutation({
    mutationFn: (payload: { containerId: string; body: ReceiveFormValues }) =>
      apiClient.post<ContainerContract>(`/containers/${payload.containerId}/receive`, payload.body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['containers'] });
      setReceivingContainer(null);
      reset();
    },
  });

  const page = containersQuery.data;
  const firstPageCached = qc.getQueryData<ContainersPageContract>([
    'containers',
    statusFilter,
    channelFilter,
    sortOrder,
    debouncedSearch,
    'FIRST',
  ]);
  const summary = page?.summary ?? firstPageCached?.summary ?? null;
  const items = page?.items ?? [];
  const totalCount = summary?.total ?? items.length;
  const inYardCount = summary?.inYard ?? 0;
  const over21Count = summary?.overFreeDays ?? 0;
  const abandonedCount = summary?.legalAbandonment ?? 0;
  const discrepancyCount = summary?.withDiscrepancy ?? 0;
  const pageNumber = cursorStack.length + 1;
  const hasPrevious = cursorStack.length > 0;
  const hasNext = Boolean(page?.hasMore && page.nextCursor);

  const openReceiveModal = (container: ContainerContract) => {
    setReceivingContainer(container);
    reset({
      observedSiglas: container.siglas,
      observedSealCode: container.expectedSealCode,
      notes: '',
    });
  };

  const onReceiveSubmit = handleSubmit((values) => {
    if (!receivingContainer) return;
    receiveMutation.mutate({ containerId: receivingContainer.id, body: values });
  });

  return (
    <div className="flex flex-col gap-4">
      {/* KPI Strip */}
      <KpiStrip
        items={[
          {
            id: 'in-yard',
            label: 'En Patio / Reconocimiento',
            icon: Container,
            value: formatInt(inYardCount),
            caption: 'Inventario físico activo',
            loading: containersQuery.isLoading,
          },
          {
            id: 'over-21',
            label: 'Alerta >21 Días',
            icon: Clock,
            value: formatInt(over21Count),
            caption: 'Almacenaje adicional activo',
            loading: containersQuery.isLoading,
          },
          {
            id: 'abandoned',
            label: 'Abandono Legal >35d',
            icon: TriangleAlert,
            value: formatInt(abandonedCount),
            caption: 'Cargos adicionales detenidos',
            loading: containersQuery.isLoading,
          },
          {
            id: 'discrepancies',
            label: 'Discrepancias de Precinto',
            icon: ShieldAlert,
            value: formatInt(discrepancyCount),
            caption: 'Incidencias registradas en ingreso',
            loading: containersQuery.isLoading,
          },
        ]}
      />

      {/* Tabla principal de Contenedores */}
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
                placeholder="Buscar siglas, precinto o ubicación en patio..."
                className="h-8 w-full rounded-ctrl border border-border-strong bg-canvas pr-3 pl-8 text-xs text-t1 placeholder:text-t3 focus:border-t1 sm:min-w-56 2xl:min-w-64"
              />
            </div>

            <Select
              aria-label="Filtrar contenedores por estatus"
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val as ContainerStatus | 'ALL');
                setCursorStack([]);
              }}
              options={[
                { value: 'ALL', label: 'Todos los estatus' },
                ...CONTAINER_STATUSES.map((status) => ({
                  value: status,
                  label: STATUS_LABELS[status],
                })),
              ]}
              className="h-8 rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs font-medium text-t1 hover:bg-sub/60"
            />

            <Select
              aria-label="Filtrar contenedores por semáforo"
              value={channelFilter}
              onChange={(val) => {
                setChannelFilter(val as CustomsChannel | 'NONE' | 'ALL');
                setCursorStack([]);
              }}
              options={[
                { value: 'ALL', label: 'Todos los semáforos' },
                ...CUSTOMS_CHANNELS.map((ch) => ({
                  value: ch,
                  label: `Canal ${CHANNEL_META[ch].label}`,
                  dotClassName: CHANNEL_META[ch].dot,
                })),
                { value: 'NONE', label: 'Sin canal' },
              ]}
              className="h-8 rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs font-medium text-t1 hover:bg-sub/60"
            />

            <Select
              aria-label="Ordenar contenedores por fecha"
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

          {canAdminContainers && (
            <button
              type="button"
              onClick={() => {
                setShowRegisterModal(true);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-t1 bg-t1 px-3 text-xs font-semibold text-card hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Registrar Contenedor</span>
            </button>
          )}
        </div>

        {!isAuthenticated ? (
          <div className="rounded-ctrl bg-sub px-3 py-4 text-center text-xs text-t2">
            Inicia sesión en el Panel General para consultar y operar contenedores en patio.
          </div>
        ) : containersQuery.isLoading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : containersQuery.isError ? (
          <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-xs text-t1">
            {containersQuery.error instanceof ApiProblemError
              ? containersQuery.error.detail
              : 'No se pudieron cargar los contenedores.'}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-ctrl bg-sub px-3 py-6 text-center text-xs text-t2">
            No hay contenedores registrados con los filtros actuales.
          </div>
        ) : (
          <div className="-mx-5 overflow-x-auto">
            <table className="table-bleed w-full text-xs">
              <thead>
                <tr className="text-left text-[0.625rem] font-semibold text-muted">
                  <th className="py-2.5 pr-2 pl-5 2xl:pr-3">Siglas</th>
                  <th className="px-2 py-2.5 2xl:px-3">Precinto BL / Físico</th>
                  <th className="px-2 py-2.5 2xl:px-3">Días en Patio</th>
                  <th className="px-2 py-2.5 2xl:px-3">Semáforo</th>
                  <th className="px-2 py-2.5 2xl:px-3">SIDUNEA</th>
                  <th className="px-2 py-2.5 2xl:px-3">Estatus</th>
                  <th className="py-2.5 pr-5 pl-2 text-right 2xl:pl-3">Acción</th>
                </tr>
              </thead>
              <tbody>
                {items.map((c) => {
                  const canReceive =
                    c.status === 'ON_VESSEL' || c.status === 'AT_PORT' || c.status === 'IN_HAULAGE';
                  const canWithdraw = c.status === 'RELEASED' && Boolean(c.exitPassNumber);
                  const needsExitPass = c.status === 'RELEASED' && !c.exitPassNumber;
                  const hasPrimaryAction =
                    canReceive || canWithdraw || (canAdminContainers && needsExitPass);
                  return (
                    <tr key={c.id} className="transition-colors hover:bg-sub/40">
                      <td className="py-3 pr-2 pl-5 whitespace-nowrap 2xl:pr-3">
                        <span
                          className={`flex items-center gap-1.5 font-semibold tabular-nums ${
                            c.hasDiscrepancy ? 'text-channel-red dark:text-[#f87171]' : 'text-t1'
                          }`}
                        >
                          {c.siglas}
                          {c.hasDiscrepancy && (
                            <span title="Discrepancia de precinto/siglas detectada">
                              <ShieldAlert className="h-4 w-4 shrink-0 text-channel-red dark:text-[#f87171]" />
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="px-2 py-3 whitespace-nowrap text-t2 2xl:px-3">
                        <span className="block font-medium tabular-nums text-t1">
                          {c.expectedSealCode}
                        </span>
                        <span className="mt-0.5 block text-[0.65625rem] tabular-nums text-muted">
                          Físico: {c.physicalSealCode ?? 'Pendiente'}
                        </span>
                      </td>
                      <td className="px-2 py-3 whitespace-nowrap font-semibold tabular-nums text-t1 2xl:px-3">
                        {formatInt(c.daysInYard)}d
                        {c.isOverFreeDays && (
                          <span className="ml-1 inline-flex rounded-chip bg-act px-1.5 py-0.5 text-[0.625rem] font-semibold text-t1">
                            &gt;21d
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-3 2xl:px-3">
                        <Select
                          aria-label={`Semáforo de ${c.siglas}`}
                          value={c.customsChannel ?? ''}
                          placeholder="Sin canal"
                          disabled={channelMutation.isPending}
                          onChange={(val) => {
                            const nextChannel = val as CustomsChannel | '';
                            if (!nextChannel) return;
                            if (c.status !== 'IN_YARD' && c.status !== 'IN_INSPECTION') {
                              setChannelBlockModal({
                                container: c,
                                reason:
                                  c.status === 'LEGAL_ABANDONMENT'
                                    ? `El contenedor ${c.siglas} se encuentra en Abandono Legal. No es posible asignar ni modificar su semáforo aduanal.`
                                    : `El contenedor ${c.siglas} tiene estatus "${STATUS_LABELS[c.status]}" y no está en patio. Solo se puede asignar o cambiar el semáforo aduanal cuando el contenedor está En Patio o En Reconocimiento.`,
                                canReceiveNow: canReceive,
                              });
                              return;
                            }
                            channelMutation.mutate({ container: c, channel: nextChannel });
                          }}
                          options={CUSTOMS_CHANNELS.map((ch) => ({
                            value: ch,
                            label: CHANNEL_META[ch].label,
                            dotClassName: CHANNEL_META[ch].dot,
                          }))}
                          className={`h-7 w-22 rounded-ctrl border border-transparent px-2 text-[0.65625rem] font-semibold 2xl:w-24 2xl:px-2.5 ${
                            c.customsChannel
                              ? CHANNEL_META[c.customsChannel].badge
                              : 'bg-sub text-t2 hover:bg-act hover:text-t1'
                          }`}
                        />
                      </td>
                      <td className="px-2 py-3 whitespace-nowrap text-t2 2xl:px-3">
                        {c.siduneaReference ? (
                          <span className="inline-flex items-center gap-1 tabular-nums text-t1">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            {c.siduneaReference}
                          </span>
                        ) : (
                          <span className="text-t3">Pendiente</span>
                        )}
                      </td>
                      <td className="px-2 py-3 whitespace-nowrap 2xl:px-3">
                        <span className="inline-flex items-center rounded-chip bg-act px-2 py-0.5 text-[0.65625rem] font-semibold text-t1">
                          {STATUS_LABELS[c.status]}
                        </span>
                      </td>
                      <td className="py-3 pr-5 pl-2 text-right whitespace-nowrap 2xl:pl-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {!isCustomsAgent && canReceive && (
                            <button
                              type="button"
                              onClick={() => {
                                openReceiveModal(c);
                              }}
                              className="inline-flex h-8 w-24 items-center justify-center rounded-ctrl border border-t1 bg-t1 px-2 text-[0.6875rem] font-semibold text-card hover:opacity-90 2xl:w-25"
                            >
                              Ingresar
                            </button>
                          )}
                          {!isCustomsAgent && canWithdraw && (
                            <button
                              type="button"
                              disabled={withdrawMutation.isPending}
                              onClick={() => {
                                withdrawMutation.mutate(c.id);
                              }}
                              title={`Registrar salida definitiva con Pase ${c.exitPassNumber}`}
                              className="inline-flex h-8 w-24 items-center justify-center gap-1 rounded-ctrl border border-t1 bg-t1 px-2 text-[0.6875rem] font-semibold text-card hover:opacity-90 disabled:opacity-50 2xl:w-25"
                            >
                              <LogOut className="h-3.5 w-3.5 shrink-0" />
                              <span>Retirar</span>
                            </button>
                          )}
                          {canAdminContainers && needsExitPass && (
                            <button
                              type="button"
                              onClick={() => {
                                setActionError(null);
                                setManageContainer(c);
                              }}
                              title="Falta emitir el Pase de Salida interno antes de retirar"
                              className="inline-flex h-8 w-24 items-center justify-center gap-1 rounded-ctrl border border-transparent bg-channel-yellow/26 px-2 text-[0.6875rem] font-semibold text-[#783f04] transition-colors hover:bg-channel-yellow/34 dark:bg-channel-yellow/14 dark:text-[#f8c66c] dark:hover:bg-channel-yellow/22 2xl:w-25"
                            >
                              <LogOut className="h-3.5 w-3.5 shrink-0" />
                              <span>Emitir Pase</span>
                            </button>
                          )}
                          {!isCustomsAgent && !hasPrimaryAction && (
                            <span
                              aria-hidden="true"
                              className="inline-flex h-8 w-24 shrink-0 rounded-ctrl border border-dashed border-hairline bg-sub/25 2xl:w-25"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setChargesContainer(c);
                            }}
                            title="Ver cargos acumulados"
                            className="inline-flex h-8 w-24 items-center justify-center gap-1 rounded-ctrl border border-border-strong bg-card px-2 text-[0.6875rem] font-semibold text-t1 transition-colors hover:bg-sub 2xl:w-25"
                          >
                            <DollarSign className="h-3.5 w-3.5 shrink-0" />
                            <span>Cargos</span>
                          </button>
                          {canAdminContainers && (
                            <button
                              type="button"
                              onClick={() => {
                                setActionError(null);
                                setManageContainer(c);
                              }}
                              title="Gestionar flujo del contenedor"
                              className="inline-flex h-8 w-24 items-center justify-center gap-1 rounded-ctrl border border-border-strong bg-card px-2 text-[0.6875rem] font-semibold text-t1 transition-colors hover:bg-sub 2xl:w-25"
                            >
                              <Settings2 className="h-3.5 w-3.5 shrink-0" />
                              <span>Gestionar</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalCount > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-[0.6875rem] text-muted">
            <span>
              Página <strong className="text-t1">{pageNumber}</strong> · Mostrando{' '}
              <strong className="text-t1">{items.length}</strong> de{' '}
              <strong className="text-t1">{formatInt(totalCount)}</strong> contenedores
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!hasPrevious || containersQuery.isFetching}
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
                disabled={!hasNext || containersQuery.isFetching}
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

      {/* Modal de Registro de Contenedor */}
      {showRegisterModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Registrar Contenedor"
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65"
        >
          <div className="flex w-full max-w-115 flex-col gap-3.5 rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-t1">Registrar Contenedor</h3>
              <button
                type="button"
                aria-label="Cerrar modal"
                onClick={() => {
                  setShowRegisterModal(false);
                }}
                className="rounded-ctrl p-1 text-t2 hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                void registerForm.handleSubmit((values) => {
                  registerMutation.mutate(values);
                })(e);
              }}
              className="flex flex-col gap-3"
              noValidate
            >
              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Expediente
                </label>
                <Controller
                  control={registerForm.control}
                  name="expedienteId"
                  render={({ field }) => (
                    <Select
                      aria-label="Expediente"
                      value={field.value}
                      onChange={field.onChange}
                      searchable
                      searchPlaceholder="Buscar expediente, BL o consignatario..."
                      emptyMessage="No se encontraron expedientes."
                      placeholder={
                        expedientesQuery.isLoading
                          ? 'Cargando expedientes...'
                          : 'Selecciona un expediente...'
                      }
                      options={(expedientesQuery.data?.items ?? []).map((exp) => ({
                        value: exp.id,
                        label: `${exp.correlative} · ${exp.masterBl} (${exp.consigneeName})`,
                      }))}
                      className="h-10 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                    />
                  )}
                />
                {registerForm.formState.errors.expedienteId && (
                  <p className="mt-0.5 text-[0.6875rem] text-red-700 dark:text-red-400">
                    {registerForm.formState.errors.expedienteId.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Siglas del contenedor
                </label>
                <input
                  {...registerForm.register('siglas')}
                  placeholder="CMAU7654321"
                  className="h-10 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs uppercase text-t1"
                />
                {registerForm.formState.errors.siglas && (
                  <p className="mt-0.5 text-[0.6875rem] text-red-700 dark:text-red-400">
                    {registerForm.formState.errors.siglas.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Tipo de mercancía
                </label>
                <input
                  {...registerForm.register('merchandiseType')}
                  placeholder="GENERAL / ALIMENTOS / REPUESTOS / REFRIGERADA"
                  className="h-10 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs uppercase text-t1"
                />
                {registerForm.formState.errors.merchandiseType && (
                  <p className="mt-0.5 text-[0.6875rem] text-red-700 dark:text-red-400">
                    {registerForm.formState.errors.merchandiseType.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Precinto en BL (origen)
                </label>
                <input
                  {...registerForm.register('expectedSealCode')}
                  placeholder="SEAL-2026-001"
                  className="h-10 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
                {registerForm.formState.errors.expectedSealCode && (
                  <p className="mt-0.5 text-[0.6875rem] text-red-700 dark:text-red-400">
                    {registerForm.formState.errors.expectedSealCode.message}
                  </p>
                )}
              </div>

              {registerMutation.isError && (
                <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-[0.6875rem] text-t1">
                  {registerMutation.error instanceof ApiProblemError
                    ? registerMutation.error.detail
                    : 'No fue posible registrar el contenedor.'}
                </div>
              )}

              <div className="mt-1 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowRegisterModal(false);
                  }}
                  className="min-h-10 rounded-ctrl border border-border-strong bg-card px-4 text-xs font-semibold text-t1 hover:bg-sub"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={registerMutation.isPending}
                  className="min-h-10 rounded-ctrl border border-t1 bg-t1 px-5 text-xs font-semibold text-card hover:opacity-90 disabled:opacity-60"
                >
                  {registerMutation.isPending ? 'Guardando...' : 'Registrar Contenedor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal táctil de Recepción en Patio */}
      {receivingContainer && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65">
          <div className="flex w-full max-w-115 flex-col gap-3.5 rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-t1">
                  Recepción en Patio · {receivingContainer.siglas}
                </h3>
                <p className="text-[0.6875rem] text-muted">
                  Precinto esperado en BL: {receivingContainer.expectedSealCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReceivingContainer(null);
                }}
                className="rounded-ctrl p-1 text-t2 hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                void onReceiveSubmit(e);
              }}
              className="flex flex-col gap-3"
              noValidate
            >
              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Siglas observadas físicamente
                </label>
                <input
                  {...register('observedSiglas')}
                  className="h-11 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
                {errors.observedSiglas && (
                  <p className="mt-0.5 text-[0.6875rem] text-red-700 dark:text-red-400">
                    {errors.observedSiglas.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Precinto físico verificado
                </label>
                <input
                  {...register('observedSealCode')}
                  className="h-11 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
                {errors.observedSealCode && (
                  <p className="mt-0.5 text-[0.6875rem] text-red-700 dark:text-red-400">
                    {errors.observedSealCode.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Observaciones (obligatorio si hay discrepancia)
                </label>
                <input
                  {...register('notes')}
                  placeholder="Estado del precinto / observaciones de patio"
                  className="h-11 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
              </div>

              {receiveMutation.isError && (
                <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-[0.6875rem] text-t1">
                  {receiveMutation.error instanceof ApiProblemError
                    ? receiveMutation.error.detail
                    : 'No fue posible registrar el ingreso a patio.'}
                </div>
              )}

              <div className="mt-1 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setReceivingContainer(null);
                  }}
                  className="min-h-11 rounded-ctrl border border-border-strong bg-card px-4 text-xs font-semibold text-t1 hover:bg-sub"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={receiveMutation.isPending}
                  className="min-h-11 rounded-ctrl border border-t1 bg-t1 px-5 text-xs font-semibold text-card hover:opacity-90 disabled:opacity-60"
                >
                  {receiveMutation.isPending ? 'Registrando...' : 'Confirmar Ingreso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal de bloqueo: cambio de semáforo solo permitido en patio */}
      {channelBlockModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="channel-block-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65"
        >
          <div className="flex w-full max-w-105 flex-col gap-3.5 rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4.5 w-4.5 shrink-0 text-amber-700 dark:text-amber-400" />
                <h3 id="channel-block-title" className="text-sm font-semibold text-t1">
                  Cambio de semáforo no permitido
                </h3>
              </div>
              <button
                type="button"
                aria-label="Cerrar aviso"
                onClick={() => {
                  setChannelBlockModal(null);
                }}
                className="rounded-ctrl p-1 text-muted hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-t2">{channelBlockModal.reason}</p>

            <div className="mt-1 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setChannelBlockModal(null);
                }}
                className="min-h-9 rounded-ctrl border border-border-strong bg-card px-4 text-xs font-semibold text-t1 hover:bg-sub"
              >
                Entendido
              </button>
              {channelBlockModal.canReceiveNow && (
                <button
                  type="button"
                  onClick={() => {
                    const target = channelBlockModal.container;
                    setChannelBlockModal(null);
                    openReceiveModal(target);
                  }}
                  className="min-h-9 rounded-ctrl border border-t1 bg-t1 px-4 text-xs font-semibold text-card hover:opacity-90"
                >
                  Recibir en Patio ahora
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal de Cargos Acumulados previo al retiro (RF-07) */}
      {chargesContainer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65">
          <div className="flex w-full max-w-md flex-col gap-3 rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-t1">
                  Cargos Acumulados · {chargesContainer.siglas}
                </h3>
                <p className="text-[0.6875rem] text-muted">Detalle estimado previo al retiro</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setChargesContainer(null);
                }}
                className="rounded-ctrl p-1 text-muted hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {accruedChargesQuery.isLoading ? (
              <TableSkeleton rows={4} columns={2} />
            ) : accruedChargesQuery.data ? (
              <div className="flex flex-col gap-2 text-xs">
                <div className="rounded-ctrl bg-sub p-3">
                  <div className="flex justify-between py-1">
                    <span className="text-t2">Permanencia en patio</span>
                    <strong className="text-t1">
                      {formatInt(accruedChargesQuery.data.daysInYard)}d (
                      {formatInt(accruedChargesQuery.data.extraDays)}d extra)
                    </strong>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-t2">Almacenaje base</span>
                    <span className="tabular-nums text-t1">
                      {formatMoney(accruedChargesQuery.data.storageUsd, 'USD')}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-t2">Almacenaje días extra (&gt;21d)</span>
                    <span className="tabular-nums text-t1">
                      {formatMoney(accruedChargesQuery.data.extraStorageUsd, 'USD')}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-t2">Servicios de patio</span>
                    <span className="tabular-nums text-t1">
                      {formatMoney(accruedChargesQuery.data.servicesUsd, 'USD')}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-t2">Gastos Bolipuertos</span>
                    <span className="tabular-nums text-t1">
                      {formatMoney(accruedChargesQuery.data.bolipuertosUsd, 'USD')}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-t2">Descuento autorizado</span>
                    <span className="tabular-nums text-t1">
                      -{formatMoney(accruedChargesQuery.data.discountUsd, 'USD')}
                    </span>
                  </div>
                  <div className="mt-2 flex justify-between border-t border-hairline pt-2 font-semibold">
                    <span className="text-t1">Total a pagar (USD)</span>
                    <span className="tabular-nums text-t1">
                      {formatMoney(accruedChargesQuery.data.totalUsd, 'USD')}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 text-[0.6875rem] text-muted">
                    <span>
                      Equivalente Bs (BCV {accruedChargesQuery.data.exchangeRateBcv.toFixed(2)})
                    </span>
                    <strong className="tabular-nums text-t1">
                      {formatMoney(accruedChargesQuery.data.totalVes, 'VES')}
                    </strong>
                  </div>
                </div>
                {accruedChargesQuery.data.preliquidationCorrelative && (
                  <p className="text-[0.6875rem] text-muted">
                    Preliquidación asociada:{' '}
                    <strong className="text-t1">
                      {accruedChargesQuery.data.preliquidationCorrelative}
                    </strong>{' '}
                    ({accruedChargesQuery.data.preliquidationStatus})
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-muted">No se pudieron cargar los cargos acumulados.</p>
            )}
          </div>
        </div>
      )}

      {/* Modal de Gestión integral del Contenedor (RF-04, RF-10, RF-11, RF-14, RF-15) */}
      {manageContainer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65">
          <div className="flex max-h-[88vh] w-full max-w-xl flex-col gap-3 overflow-y-auto rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-t1">
                  Gestión de Contenedor · {manageContainer.siglas}
                </h3>
                <p className="text-[0.6875rem] text-muted">
                  Mercancía: {manageContainer.merchandiseType} · Estatus:{' '}
                  {STATUS_LABELS[manageContainer.status]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setManageContainer(null);
                }}
                className="rounded-ctrl p-1 text-muted hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {actionError && (
              <div className="rounded-ctrl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                {actionError}
              </div>
            )}

            {/* RF-10: Bolipuertos y Acta de Recepción */}
            <div className="rounded-ctrl border border-hairline bg-canvas p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-t1">
                  1. Soporte Bolipuertos y Acta de Recepción
                </span>
                {manageContainer.receivedAt && (
                  <button
                    type="button"
                    onClick={() => {
                      void (async () => {
                        setActionError(null);
                        try {
                          await openOfficialPdf('RECEIPT_ACT', manageContainer.id);
                        } catch (err: unknown) {
                          setActionError(
                            getErrorMessage(err, 'No fue posible descargar el Acta de Recepción.'),
                          );
                        }
                      })();
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 hover:bg-sub"
                  >
                    <Printer className="h-3 w-3" />
                    <span>Acta Recepción PDF</span>
                  </button>
                )}
              </div>
              {manageContainer.bolipuertosPaymentRef ? (
                <p className="text-[0.6875rem] text-t2">
                  Soporte confirmado:{' '}
                  <strong className="text-t1">{manageContainer.bolipuertosPaymentRef}</strong>
                </p>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={bolipuertosRef}
                    onChange={(e) => {
                      setBolipuertosRef(e.target.value);
                    }}
                    placeholder="Ref. pago/gastos Bolipuertos (ej. BP-2026-881)"
                    className="h-8 flex-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-xs text-t1"
                  />
                  <button
                    type="button"
                    disabled={bolipuertosMutation.isPending || bolipuertosRef.trim().length < 3}
                    onClick={() => {
                      bolipuertosMutation.mutate({
                        containerId: manageContainer.id,
                        paymentReference: bolipuertosRef.trim(),
                      });
                    }}
                    className="h-8 rounded-ctrl border border-t1 bg-t1 px-3 text-xs font-semibold text-card disabled:opacity-50"
                  >
                    Confirmar
                  </button>
                </div>
              )}
            </div>

            {/* RF-11: Relocalización SIDUNEA */}
            <div className="rounded-ctrl border border-hairline bg-canvas p-3">
              <span className="mb-2 block text-xs font-semibold text-t1">
                2. Relocalización SIDUNEA
              </span>
              {manageContainer.siduneaReference ? (
                <p className="text-[0.6875rem] text-t2">
                  Referencia SIDUNEA:{' '}
                  <strong className="text-t1">{manageContainer.siduneaReference}</strong>
                </p>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={siduneaRefInput}
                    onChange={(e) => {
                      setSiduneaRefInput(e.target.value);
                    }}
                    placeholder="Nro. relocalización SIDUNEA"
                    className="h-8 flex-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-xs text-t1"
                  />
                  <button
                    type="button"
                    disabled={siduneaMutation.isPending || siduneaRefInput.trim().length < 3}
                    onClick={() => {
                      siduneaMutation.mutate({
                        containerId: manageContainer.id,
                        siduneaReference: siduneaRefInput.trim(),
                      });
                    }}
                    className="h-8 rounded-ctrl border border-t1 bg-t1 px-3 text-xs font-semibold text-card disabled:opacity-50"
                  >
                    Registrar
                  </button>
                </div>
              )}
            </div>

            {/* RF-14 & RF-15: Pase de Salida y Retiro Definitivo */}
            <div className="rounded-ctrl border border-hairline bg-canvas p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-t1">
                  3. Pase de Salida y Retiro Definitivo
                </span>
                {manageContainer.exitPassNumber && (
                  <button
                    type="button"
                    onClick={() => {
                      void (async () => {
                        setActionError(null);
                        try {
                          await openOfficialPdf('EXIT_PASS', manageContainer.id);
                        } catch (err: unknown) {
                          setActionError(
                            getErrorMessage(err, 'No fue posible descargar el Pase de Salida.'),
                          );
                        }
                      })();
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 hover:bg-sub"
                  >
                    <FileCheck2 className="h-3 w-3" />
                    <span>Pase de Salida PDF</span>
                  </button>
                )}
              </div>
              {manageContainer.exitPassNumber ? (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[0.6875rem] text-t2">
                  <span>
                    Planilla 84:{' '}
                    <strong className="text-t1">{manageContainer.planilla84Number}</strong> ·
                    SIDUNEA:{' '}
                    <strong className="text-t1">
                      {manageContainer.siduneaExitPassNumber ?? '—'}
                    </strong>{' '}
                    · Interno: <strong className="text-t1">{manageContainer.exitPassNumber}</strong>
                  </span>
                  {manageContainer.status === 'RELEASED' && (
                    <button
                      type="button"
                      disabled={withdrawMutation.isPending}
                      onClick={() => {
                        withdrawMutation.mutate(manageContainer.id);
                      }}
                      className="h-8 rounded-ctrl border border-t1 bg-t1 px-3 text-xs font-semibold text-card disabled:opacity-50"
                    >
                      Registrar Retiro Definitivo
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={planilla84Input}
                    onChange={(e) => {
                      setPlanilla84Input(e.target.value);
                    }}
                    placeholder="Planilla 84"
                    className="h-8 rounded-ctrl border border-border-strong bg-card px-2.5 text-xs text-t1"
                  />
                  <input
                    type="text"
                    value={siduneaExitPassInput}
                    onChange={(e) => {
                      setSiduneaExitPassInput(e.target.value);
                    }}
                    placeholder="Pase Salida SIDUNEA"
                    className="h-8 rounded-ctrl border border-border-strong bg-card px-2.5 text-xs text-t1"
                  />
                  <input
                    type="text"
                    value={internalExitPassInput}
                    onChange={(e) => {
                      setInternalExitPassInput(e.target.value);
                    }}
                    placeholder="Pase Interno (ej. PS-001)"
                    className="h-8 rounded-ctrl border border-border-strong bg-card px-2.5 text-xs text-t1"
                  />
                  <button
                    type="button"
                    disabled={
                      exitPassMutation.isPending ||
                      planilla84Input.trim().length < 3 ||
                      internalExitPassInput.trim().length < 3
                    }
                    onClick={() => {
                      exitPassMutation.mutate({
                        containerId: manageContainer.id,
                        planilla84Number: planilla84Input.trim(),
                        siduneaExitPassNumber: siduneaExitPassInput.trim() || undefined,
                        exitPassNumber: internalExitPassInput.trim(),
                      });
                    }}
                    className="h-8 rounded-ctrl border border-t1 bg-t1 px-3 text-xs font-semibold text-card disabled:opacity-50 sm:col-span-3"
                  >
                    Emitir Pase de Salida (requiere preliquidación saldada)
                  </button>
                </div>
              )}
            </div>

            {/* RF-04: Reasignar o Anular contenedor */}
            <div className="rounded-ctrl border border-hairline bg-canvas p-3">
              <span className="mb-2 block text-xs font-semibold text-t1">
                4. Control de Carga: Reasignar o Anular
              </span>
              <div className="mb-2 flex gap-2">
                <Select
                  aria-label="Reasignar a otro expediente"
                  value={reassignExpedienteId}
                  onChange={setReassignExpedienteId}
                  placeholder="Reasignar a otro expediente..."
                  options={(expedientesQuery.data?.items ?? [])
                    .filter((exp) => exp.id !== manageContainer.expedienteId)
                    .map((exp) => ({
                      value: exp.id,
                      label: `${exp.correlative} · ${exp.masterBl}`,
                    }))}
                  className="h-8 flex-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-xs text-t1"
                />
                <button
                  type="button"
                  disabled={reassignMutation.isPending || !reassignExpedienteId}
                  onClick={() => {
                    reassignMutation.mutate({
                      containerId: manageContainer.id,
                      targetExpedienteId: reassignExpedienteId,
                    });
                  }}
                  className="h-8 rounded-ctrl border border-border-strong bg-card px-3 text-xs font-semibold text-t1 hover:bg-sub disabled:opacity-50"
                >
                  Reasignar
                </button>
              </div>
              {manageContainer.status !== 'WITHDRAWN' && manageContainer.status !== 'CANCELLED' && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => {
                      setCancelReason(e.target.value);
                    }}
                    placeholder="Motivo de anulación..."
                    className="h-8 flex-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-xs text-t1"
                  />
                  <button
                    type="button"
                    disabled={cancelContainerMutation.isPending || cancelReason.trim().length < 3}
                    onClick={() => {
                      cancelContainerMutation.mutate({
                        containerId: manageContainer.id,
                        reason: cancelReason.trim(),
                      });
                    }}
                    className="h-8 rounded-ctrl border border-red-700 bg-red-700 px-3 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    Anular Contenedor
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
