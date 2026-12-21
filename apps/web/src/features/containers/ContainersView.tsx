import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Search, ShieldAlert, CheckCircle2, X } from 'lucide-react';
import {
  CONTAINER_SIZES,
  type ContainerContract,
  type ContainerSize,
  type ContainerStatus,
  type ExpedientesPageContract,
} from '@almacen/contracts';
import { apiClient } from '@/shared/http/http-client';
import { TableSkeleton } from '@/shared/ui/Skeleton';
import { ApiProblemError } from '@/shared/http/api-problem-error';

const SIZE_LABELS: Record<ContainerSize, string> = {
  '20FT': "20' Estándar",
  '40FT': "40' Estándar",
  '40HC': "40' High Cube",
  REEFER_40: "40' Reefer",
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
};

const receiveSchema = z.object({
  observedSiglas: z.string().trim().min(4, 'Las siglas observadas son obligatorias.'),
  observedSealCode: z.string().trim().min(3, 'El precinto físico es obligatorio.'),
  yardSlot: z.string().trim().min(2, 'La ubicación en patio es obligatoria.'),
  notes: z.string().trim().max(300).optional(),
});

type ReceiveFormValues = z.infer<typeof receiveSchema>;

const registerContainerSchema = z.object({
  expedienteId: z.uuid('Selecciona un expediente válido.'),
  siglas: z.string().trim().min(4, 'Las siglas del contenedor son obligatorias (ej. CMAU1234567).'),
  size: z.enum(CONTAINER_SIZES),
  expectedSealCode: z.string().trim().min(3, 'El precinto de origen es obligatorio.'),
});

type RegisterContainerFormValues = z.infer<typeof registerContainerSchema>;

export function ContainersView({ isAuthenticated }: { isAuthenticated: boolean }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ContainerStatus | 'ALL'>('ALL');
  const [receivingContainer, setReceivingContainer] = useState<ContainerContract | null>(null);
  const [showRegisterModal, setShowRegisterModal] = useState(false);

  const expedientesQuery = useQuery({
    queryKey: ['expedientes', 'selector'],
    queryFn: ({ signal }) =>
      apiClient.get<ExpedientesPageContract>('/expedientes?limit=100', signal),
    enabled: isAuthenticated && showRegisterModal,
    retry: false,
  });

  const registerForm = useForm<RegisterContainerFormValues>({
    resolver: zodResolver(registerContainerSchema),
    defaultValues: {
      expedienteId: '',
      siglas: '',
      size: '40HC',
      expectedSealCode: '',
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

  const containersQuery = useQuery({
    queryKey: ['containers', statusFilter, search],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const qs = params.toString();
      return apiClient.get<ContainerContract[]>(`/containers${qs ? `?${qs}` : ''}`, signal);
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

  const items = containersQuery.data ?? [];
  const inYardCount = items.filter(
    (c) => c.status === 'IN_YARD' || c.status === 'IN_INSPECTION',
  ).length;
  const over21Count = items.filter(
    (c) => c.isOverFreeDays && c.status !== 'LEGAL_ABANDONMENT',
  ).length;
  const abandonedCount = items.filter((c) => c.status === 'LEGAL_ABANDONMENT').length;
  const discrepancyCount = items.filter((c) => c.hasDiscrepancy).length;

  const openReceiveModal = (container: ContainerContract) => {
    setReceivingContainer(container);
    reset({
      observedSiglas: container.siglas,
      observedSealCode: container.expectedSealCode,
      yardSlot: '',
      notes: '',
    });
  };

  const onReceiveSubmit = handleSubmit((values) => {
    if (!receivingContainer) return;
    receiveMutation.mutate({ containerId: receivingContainer.id, body: values });
  });

  return (
    <div className="flex flex-col gap-2.5">
      {/* KPI Strip estilo prototipo-almacen-logistico.html */}
      <section className="grid grid-cols-1 rounded-card border border-hairline bg-card sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex min-h-24 flex-col justify-between p-4">
          <span className="text-[11px] text-muted">En Patio / Reconocimiento</span>
          <strong className="text-[28px] font-semibold leading-tight tracking-tight text-t1 tabular-nums">
            {inYardCount}
          </strong>
          <span className="text-[10.5px] text-t3">Inventario físico activo</span>
        </div>
        <div className="flex min-h-24 flex-col justify-between border-t border-hairline p-4 sm:border-t-0 sm:border-l">
          <span className="text-[11px] text-muted">Alerta &gt;21 Días</span>
          <strong className="text-[28px] font-semibold leading-tight tracking-tight text-t1 tabular-nums">
            {over21Count}
          </strong>
          <span className="text-[10.5px] text-t3">Almacenaje adicional activo</span>
        </div>
        <div className="flex min-h-24 flex-col justify-between border-t border-hairline p-4 lg:border-t-0 lg:border-l">
          <span className="text-[11px] text-muted">Abandono Legal &gt;35d</span>
          <strong className="text-[28px] font-semibold leading-tight tracking-tight text-t1 tabular-nums">
            {abandonedCount}
          </strong>
          <span className="text-[10.5px] text-t3">Cargos adicionales detenidos</span>
        </div>
        <div className="flex min-h-24 flex-col justify-between border-t border-hairline p-4 sm:border-l lg:border-t-0">
          <span className="text-[11px] text-muted">Discrepancias de Precinto</span>
          <strong className="text-[28px] font-semibold leading-tight tracking-tight text-t1 tabular-nums">
            {discrepancyCount}
          </strong>
          <span className="text-[10.5px] text-t3">Incidencias registradas en ingreso</span>
        </div>
      </section>

      {/* Tabla principal de Contenedores */}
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
                placeholder="Buscar siglas, precinto o ubicación en patio..."
                className="h-8 min-w-65 rounded-ctrl border border-border-strong bg-canvas pr-3 pl-8 text-xs text-t1 placeholder:text-t3 focus:border-t1 focus:outline-none"
              />
            </div>

            {(['ALL', 'AT_PORT', 'IN_YARD', 'RELEASED', 'LEGAL_ABANDONMENT'] as const).map(
              (status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => {
                    setStatusFilter(status);
                  }}
                  className={`rounded-chip border px-3 py-1.5 text-[11px] font-semibold ${
                    statusFilter === status
                      ? 'border-t1 bg-act text-t1'
                      : 'border-border-strong bg-card text-t2 hover:bg-sub hover:text-t1'
                  }`}
                >
                  {status === 'ALL' ? 'Todos' : STATUS_LABELS[status]}
                </button>
              ),
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setShowRegisterModal(true);
            }}
            className="inline-flex h-8.5 items-center gap-1.5 rounded-ctrl bg-t1 px-3 text-xs font-semibold text-card hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Registrar Contenedor</span>
          </button>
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
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-hairline text-left text-[10px] font-semibold text-muted">
                  <th className="px-2.5 py-2">Siglas / Tamaño</th>
                  <th className="px-2.5 py-2">Precinto BL / Físico</th>
                  <th className="px-2.5 py-2">Ubicación Patio</th>
                  <th className="px-2.5 py-2 text-right">Días en Patio</th>
                  <th className="px-2.5 py-2">SIDUNEA</th>
                  <th className="px-2.5 py-2">Estatus</th>
                  <th className="px-2.5 py-2 text-right">Acción</th>
                </tr>
              </thead>
              <tbody>
                {items.map((c) => {
                  const canReceive =
                    c.status === 'ON_VESSEL' || c.status === 'AT_PORT' || c.status === 'IN_HAULAGE';
                  return (
                    <tr
                      key={c.id}
                      className="border-b border-hairline last:border-b-0 hover:bg-sub/40"
                    >
                      <td className="px-2.5 py-3">
                        <span className="flex items-center gap-1.5 font-semibold text-t1">
                          {c.siglas}
                          {c.hasDiscrepancy && (
                            <span title="Discrepancia de precinto/siglas detectada">
                              <ShieldAlert className="h-3.5 w-3.5 text-amber-700" />
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block text-[10px] text-muted">{c.size}</span>
                      </td>
                      <td className="px-2.5 py-3 text-t2">
                        <span className="block font-medium text-t1">{c.expectedSealCode}</span>
                        <span className="mt-0.5 block text-[10px] text-muted">
                          Físico: {c.physicalSealCode ?? 'Pendiente'}
                        </span>
                      </td>
                      <td className="px-2.5 py-3 text-t2">{c.yardSlot ?? '—'}</td>
                      <td className="px-2.5 py-3 text-right font-semibold tabular-nums text-t1">
                        {c.daysInYard}d
                        {c.isOverFreeDays && (
                          <span className="ml-1.5 inline-flex rounded-chip bg-act px-1.5 py-0.5 text-[10px] font-semibold text-t1">
                            &gt;21d
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-3 text-t2">
                        {c.siduneaReference ? (
                          <span className="inline-flex items-center gap-1 text-t1">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {c.siduneaReference}
                          </span>
                        ) : (
                          <span className="text-t3">Pendiente</span>
                        )}
                      </td>
                      <td className="px-2.5 py-3">
                        <span className="inline-flex items-center rounded-chip bg-act px-2 py-1 text-[10px] font-semibold text-t1">
                          {STATUS_LABELS[c.status]}
                        </span>
                      </td>
                      <td className="px-2.5 py-3 text-right">
                        {canReceive ? (
                          <button
                            type="button"
                            onClick={() => {
                              openReceiveModal(c);
                            }}
                            className="inline-flex min-h-8.5 items-center rounded-ctrl border border-t1 bg-t1 px-3 text-[11px] font-semibold text-card hover:opacity-90"
                          >
                            Ingresar a Patio
                          </button>
                        ) : (
                          <span className="text-[11px] text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal de Registro de Contenedor */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-t1/45 p-4">
          <div className="flex w-full max-w-115 flex-col gap-3.5 rounded-card border border-t1 bg-card p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-t1">Registrar Contenedor</h3>
              <button
                type="button"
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
                <label className="mb-1 block text-[11px] font-semibold text-t2">Expediente</label>
                <select
                  {...registerForm.register('expedienteId')}
                  className="h-10 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                >
                  <option value="">
                    {expedientesQuery.isLoading
                      ? 'Cargando expedientes...'
                      : 'Selecciona un expediente...'}
                  </option>
                  {(expedientesQuery.data?.items ?? []).map((exp) => (
                    <option key={exp.id} value={exp.id}>
                      {exp.correlative} · {exp.masterBl} ({exp.consigneeName})
                    </option>
                  ))}
                </select>
                {registerForm.formState.errors.expedienteId && (
                  <p className="mt-0.5 text-[11px] text-red-700">
                    {registerForm.formState.errors.expedienteId.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-t2">
                    Siglas del contenedor
                  </label>
                  <input
                    {...registerForm.register('siglas')}
                    placeholder="CMAU7654321"
                    className="h-10 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs uppercase text-t1"
                  />
                  {registerForm.formState.errors.siglas && (
                    <p className="mt-0.5 text-[11px] text-red-700">
                      {registerForm.formState.errors.siglas.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-t2">Tamaño</label>
                  <select
                    {...registerForm.register('size')}
                    className="h-10 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                  >
                    {CONTAINER_SIZES.map((sz) => (
                      <option key={sz} value={sz}>
                        {SIZE_LABELS[sz]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-t2">
                  Precinto en BL (origen)
                </label>
                <input
                  {...registerForm.register('expectedSealCode')}
                  placeholder="SEAL-2026-001"
                  className="h-10 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
                {registerForm.formState.errors.expectedSealCode && (
                  <p className="mt-0.5 text-[11px] text-red-700">
                    {registerForm.formState.errors.expectedSealCode.message}
                  </p>
                )}
              </div>

              {registerMutation.isError && (
                <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-[11px] text-t1">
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
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-t1/45 p-4">
          <div className="flex w-full max-w-115 flex-col gap-3.5 rounded-card border border-t1 bg-card p-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-t1">
                  Recepción en Patio · {receivingContainer.siglas}
                </h3>
                <p className="text-[11px] text-muted">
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
                <label className="mb-1 block text-[11px] font-semibold text-t2">
                  Siglas observadas físicamente
                </label>
                <input
                  {...register('observedSiglas')}
                  className="h-11 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
                {errors.observedSiglas && (
                  <p className="mt-0.5 text-[11px] text-red-700">{errors.observedSiglas.message}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-t2">
                  Precinto físico verificado
                </label>
                <input
                  {...register('observedSealCode')}
                  className="h-11 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
                {errors.observedSealCode && (
                  <p className="mt-0.5 text-[11px] text-red-700">
                    {errors.observedSealCode.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-t2">
                  Ubicación asignada en patio (Slot)
                </label>
                <input
                  {...register('yardSlot')}
                  placeholder="A-04"
                  className="h-11 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
                {errors.yardSlot && (
                  <p className="mt-0.5 text-[11px] text-red-700">{errors.yardSlot.message}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-t2">
                  Observaciones (obligatorio si hay discrepancia)
                </label>
                <input
                  {...register('notes')}
                  placeholder="Estado del precinto / observaciones de patio"
                  className="h-11 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
              </div>

              {receiveMutation.isError && (
                <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-[11px] text-t1">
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
    </div>
  );
}
