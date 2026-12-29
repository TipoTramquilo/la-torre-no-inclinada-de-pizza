import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileCheck2,
  FileText,
  FolderKanban,
  FolderOpen,
  Layers,
  ListChecks,
  Plus,
  Printer,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  CARGO_TYPES,
  ENTRY_MODALITIES,
  EXPEDIENTE_STATUSES,
  type ConsolidatedContainerItemContract,
  type ConsolidatedRequestGroupContract,
  type ContainersPageContract,
  type ContainerStatus,
  type ExpedienteContract,
  type ExpedienteDetailContract,
  type ExpedientesPageContract,
  type ExpedienteStatus,
  type WarehouseContract,
} from '@almacen/contracts';
import { formatInt } from '@/shared/format/number';
import { openAttachment } from '@/shared/http/open-official-pdf';
import { useFilePicker } from '@/shared/ui/use-file-picker';
import { FileDropZone } from '@/shared/ui/FileDropZone';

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
import { apiClient } from '@/shared/http/http-client';
import { ApiProblemError } from '@/shared/http/api-problem-error';
import { KpiStrip } from '@/shared/ui/KpiStrip';
import { Select } from '@/shared/ui/Select';
import { ListSkeleton, TableSkeleton } from '@/shared/ui/Skeleton';
import { downloadCsvFile, printListDocument } from '@/shared/export/export-list';

const STATUS_LABELS: Record<ExpedienteStatus, string> = {
  OPEN: 'Abierto',
  CONSOLIDATED: 'Consolidado',
  SENIAT_SUBMITTED: 'Trámite SENIAT',
  IN_OPERATION: 'En Operación',
  CLOSED: 'Cerrado',
  CANCELLED: 'Anulado',
};

const MODALITY_LABELS = {
  VESSEL_SIDE: 'Costado de Buque',
  AGD_TRANSFER: 'Transferencia',
} as const;

const CARGO_LABELS = {
  FULL: 'Full',
  CONSOLIDATED: 'Consolidada',
} as const;

type DocumentKind = 'LETTER' | 'MASTER_BL' | 'HOUSE_BL' | 'OTHER';

const DOCUMENT_KIND_LABELS: Record<DocumentKind, string> = {
  LETTER: 'Carta de Solicitud',
  MASTER_BL: 'Master BL',
  HOUSE_BL: 'House BL',
  OTHER: 'Otro documento',
};

interface ExpedienteAttachment {
  id: string;
  expedienteId: string;
  documentKind: DocumentKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

async function fileToBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

const createExpedienteSchema = z.object({
  warehouseId: z.string().optional(),
  masterBl: z.string().trim().min(3, 'El número de BL es obligatorio.'),
  vesselName: z.string().trim().min(2, 'El buque es obligatorio.'),
  voyageNumber: z.string().trim().min(1, 'El viaje es obligatorio.'),
  shippingLine: z.string().trim().min(2, 'La naviera es obligatoria.'),
  entryModality: z.enum(ENTRY_MODALITIES),
  cargoType: z.enum(CARGO_TYPES),
  consigneeName: z.string().trim().min(2, 'El consignatario es obligatorio.'),
});

type CreateExpedienteForm = z.infer<typeof createExpedienteSchema>;

interface ExpedientesViewProps {
  isAuthenticated: boolean;
  isCustomsAgent?: boolean;
  warehouses?: WarehouseContract[];
  defaultWarehouseId?: string;
}

const PAGE_SIZE = 10;

export function ExpedientesView({
  isAuthenticated,
  isCustomsAgent = false,
  warehouses = [],
  defaultWarehouseId = '',
}: ExpedientesViewProps) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ExpedienteStatus | 'ALL'>('ALL');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [consolidatedOpen, setConsolidatedOpen] = useState(false);
  const [selectedVesselGroup, setSelectedVesselGroup] =
    useState<ConsolidatedRequestGroupContract | null>(null);
  const [selectedExpedienteId, setSelectedExpedienteId] = useState<string | null>(null);
  const [docKind, setDocKind] = useState<DocumentKind>('LETTER');
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => {
      clearTimeout(timer);
    };
  }, [search]);

  const currentCursor = cursorStack.at(-1);

  const detailQuery = useQuery({
    queryKey: ['expedientes', 'detail', selectedExpedienteId],
    queryFn: ({ signal }) =>
      apiClient.get<ExpedienteDetailContract>(`/expedientes/${selectedExpedienteId ?? ''}`, signal),
    enabled: isAuthenticated && Boolean(selectedExpedienteId),
    retry: false,
  });

  const detailContainersQuery = useQuery({
    queryKey: ['containers', 'by-expediente', selectedExpedienteId],
    queryFn: ({ signal }) =>
      apiClient.get<ContainersPageContract>(
        `/containers?limit=100&expedienteId=${encodeURIComponent(selectedExpedienteId ?? '')}`,
        signal,
      ),
    enabled: isAuthenticated && Boolean(selectedExpedienteId),
    retry: false,
  });

  const attachmentsQuery = useQuery({
    queryKey: ['expedientes', 'attachments', selectedExpedienteId],
    queryFn: ({ signal }) =>
      apiClient.get<ExpedienteAttachment[]>(
        `/documents/expedientes/${selectedExpedienteId ?? ''}/attachments`,
        signal,
      ),
    enabled: isAuthenticated && Boolean(selectedExpedienteId),
    retry: false,
  });

  const uploadAttachmentMutation = useMutation({
    mutationFn: async (payload: {
      expedienteId: string;
      documentKind: DocumentKind;
      file: File;
    }) => {
      const contentBase64 = await fileToBase64(payload.file);
      return apiClient.post<ExpedienteAttachment>(
        `/documents/expedientes/${payload.expedienteId}/attachments`,
        {
          warehouseId: detailQuery.data?.warehouseId ?? (defaultWarehouseId || warehouses[0]?.id),
          documentKind: payload.documentKind,
          fileName: payload.file.name,
          contentBase64,
        },
      );
    },
    onSuccess: () => {
      setUploadError(null);
      void qc.invalidateQueries({ queryKey: ['expedientes', 'attachments', selectedExpedienteId] });
    },
    onError: (err) => {
      setUploadError(
        err instanceof ApiProblemError
          ? err.detail
          : 'No se pudo subir el documento. Verifica que sea PDF, PNG, JPG o XLSX.',
      );
    },
  });

  const attachmentPicker = useFilePicker({
    accept: '.pdf,.png,.jpg,.jpeg,.xlsx',
    disabled: uploadAttachmentMutation.isPending,
    onSelect: (file) => {
      if (selectedExpedienteId) {
        uploadAttachmentMutation.mutate({
          expedienteId: selectedExpedienteId,
          documentKind: docKind,
          file,
        });
      }
    },
  });

  const expedientesQuery = useQuery({
    queryKey: ['expedientes', statusFilter, sortOrder, debouncedSearch, currentCursor ?? 'FIRST'],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      params.set('limit', String(PAGE_SIZE));
      params.set('sortOrder', sortOrder);
      if (currentCursor) params.set('cursor', currentCursor);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (debouncedSearch) params.set('search', debouncedSearch);
      return apiClient.get<ExpedientesPageContract>(`/expedientes?${params.toString()}`, signal);
    },
    enabled: isAuthenticated,
    retry: false,
  });

  const consolidatedGroupsQuery = useQuery({
    queryKey: ['expedientes', 'consolidated-requests'],
    queryFn: ({ signal }) =>
      apiClient.get<ConsolidatedRequestGroupContract[]>(
        '/expedientes/consolidated-requests',
        signal,
      ),
    enabled: isAuthenticated && (consolidatedOpen || modalOpen),
    staleTime: 60_000,
    retry: false,
  });

  const consolidatedContainersQuery = useQuery({
    queryKey: [
      'expedientes',
      'consolidated-containers',
      selectedVesselGroup?.vesselName ?? '',
      selectedVesselGroup?.voyageNumber ?? '',
    ],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({
        vesselName: selectedVesselGroup?.vesselName ?? '',
        voyageNumber: selectedVesselGroup?.voyageNumber ?? '',
      });
      return apiClient.get<ConsolidatedContainerItemContract[]>(
        `/expedientes/consolidated-requests/containers?${params.toString()}`,
        signal,
      );
    },
    enabled: isAuthenticated && consolidatedOpen && Boolean(selectedVesselGroup),
    retry: false,
  });

  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CreateExpedienteForm>({
    resolver: zodResolver(createExpedienteSchema),
    defaultValues: {
      masterBl: '',
      vesselName: '',
      voyageNumber: '',
      shippingLine: '',
      entryModality: 'VESSEL_SIDE',
      cargoType: 'FULL',
      consigneeName: '',
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateExpedienteForm) => {
      const candidate =
        values.warehouseId && values.warehouseId.length > 0
          ? values.warehouseId
          : defaultWarehouseId.length > 0
            ? defaultWarehouseId
            : warehouses[0]?.id;
      return apiClient.post<ExpedienteContract>('/expedientes', {
        ...values,
        entryModality: isCustomsAgent ? null : values.entryModality,
        warehouseId: candidate,
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['expedientes'] });
      reset();
      setModalOpen(false);
    },
    onError: (error) => {
      if (error instanceof ApiProblemError && error.status === 422) {
        for (const param of error.invalidParams) {
          if (param.name in createExpedienteSchema.shape) {
            setError(param.name as keyof CreateExpedienteForm, { message: param.reason });
          }
        }
      }
    },
  });

  const [vesselDropdownOpen, setVesselDropdownOpen] = useState(false);
  const [batchSeniatInput, setBatchSeniatInput] = useState('');
  const vesselQuery = (watch('vesselName') ?? '').trim().toUpperCase();
  const knownVessels = [
    ...new Set([
      ...(consolidatedGroupsQuery.data ?? []).map((g) => g.vesselName),
      ...(expedientesQuery.data?.items ?? []).map((e) => e.vesselName),
    ]),
  ];
  const filteredVessels = vesselQuery
    ? knownVessels.filter((v) => v.toUpperCase().includes(vesselQuery))
    : knownVessels;

  const batchSeniatMutation = useMutation({
    mutationFn: (payload: {
      vesselName: string;
      voyageNumber: string;
      seniatRequestNumber: string;
    }) =>
      apiClient.patch<{ updatedCount: number; seniatRequestNumber: string }>(
        '/expedientes/consolidated-requests/seniat-request',
        payload,
      ),
    onSuccess: () => {
      setBatchSeniatInput('');
      void qc.invalidateQueries({ queryKey: ['expedientes'] });
    },
  });

  const updateModalityMutation = useMutation({
    mutationFn: (payload: { id: string; entryModality: 'VESSEL_SIDE' | 'AGD_TRANSFER' }) =>
      apiClient.patch<ExpedienteContract>(`/expedientes/${payload.id}/modality`, {
        entryModality: payload.entryModality,
      }),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({ queryKey: ['expedientes'] });
      void qc.invalidateQueries({ queryKey: ['expedientes', 'detail', variables.id] });
    },
  });

  const page = expedientesQuery.data;
  const firstPageCached = qc.getQueryData<ExpedientesPageContract>([
    'expedientes',
    statusFilter,
    sortOrder,
    debouncedSearch,
    'FIRST',
  ]);
  const summary = page?.summary ?? firstPageCached?.summary ?? null;
  const items = page?.items ?? [];
  const totalCount = summary?.total ?? items.length;
  const openCount = summary?.open ?? 0;
  const seniatCount = summary?.seniatSubmitted ?? 0;
  const consolidatedCount = summary?.consolidated ?? 0;
  const pageNumber = cursorStack.length + 1;
  const hasPrevious = cursorStack.length > 0;
  const hasNext = Boolean(page?.hasMore && page.nextCursor);

  const onSubmit = handleSubmit((values) => {
    createMutation.mutate(values);
  });

  return (
    <div className="flex flex-col gap-4">
      {/* KPI Strip */}
      <KpiStrip
        items={[
          {
            id: 'total',
            label: 'Total Expedientes',
            icon: FolderKanban,
            value: formatInt(totalCount),
            caption: 'Sede activa',
            loading: expedientesQuery.isLoading,
          },
          {
            id: 'open',
            label: 'Abiertos',
            icon: FolderOpen,
            value: formatInt(openCount),
            caption: 'Pendientes de trámite SENIAT',
            loading: expedientesQuery.isLoading,
          },
          {
            id: 'seniat',
            label: 'Trámite SENIAT',
            icon: FileCheck2,
            value: formatInt(seniatCount),
            caption: 'Con correlativo sellado',
            loading: expedientesQuery.isLoading,
          },
          {
            id: 'consolidated',
            label: 'Carga Consolidada',
            icon: Layers,
            value: formatInt(consolidatedCount),
            caption: 'Múltiples consignatarios',
            loading: expedientesQuery.isLoading,
          },
        ]}
      />

      {/* Tabla principal de Expedientes */}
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
                placeholder="Buscar correlativo, BL, buque o consignatario..."
                className="h-8 w-full rounded-ctrl border border-border-strong bg-canvas pr-3 pl-8 text-xs text-t1 placeholder:text-t3 focus:border-t1 sm:min-w-56 2xl:min-w-64"
              />
            </div>

            <Select
              aria-label="Filtrar expedientes por estatus"
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val as ExpedienteStatus | 'ALL');
                setCursorStack([]);
              }}
              options={[
                { value: 'ALL', label: 'Todos los estatus' },
                ...EXPEDIENTE_STATUSES.map((status) => ({
                  value: status,
                  label: STATUS_LABELS[status],
                })),
              ]}
              className="h-8 rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs font-medium text-t1 hover:bg-sub/60"
            />

            <Select
              aria-label="Ordenar expedientes por fecha"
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
            {!isCustomsAgent && (
              <button
                type="button"
                disabled={!isAuthenticated}
                onClick={() => {
                  setSelectedVesselGroup(null);
                  setConsolidatedOpen(true);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-3 text-xs font-semibold text-t1 transition-colors hover:bg-sub disabled:opacity-50"
              >
                <ListChecks className="h-3.5 w-3.5" />
                <span>Solicitud Consolidada SENIAT</span>
              </button>
            )}

            <button
              type="button"
              disabled={!isAuthenticated}
              onClick={() => {
                setModalOpen(true);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-t1 bg-t1 px-3 text-xs font-semibold text-card transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nuevo Expediente</span>
            </button>
          </div>
        </div>

        {!isAuthenticated ? (
          <div className="rounded-ctrl bg-sub px-3 py-4 text-center text-xs text-t2">
            Inicia sesión en el Panel General para consultar y registrar expedientes del almacén.
          </div>
        ) : expedientesQuery.isLoading ? (
          <TableSkeleton rows={8} columns={7} />
        ) : expedientesQuery.isError ? (
          <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-xs text-t1">
            {expedientesQuery.error instanceof ApiProblemError
              ? expedientesQuery.error.detail
              : 'No se pudieron cargar los expedientes.'}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-ctrl bg-sub px-3 py-6 text-center text-xs text-t2">
            No hay expedientes registrados con los filtros actuales.
          </div>
        ) : (
          <div className="-mx-5 overflow-x-auto">
            <table className="table-bleed w-full text-xs">
              <thead>
                <tr className="text-left text-[0.625rem] font-semibold text-muted">
                  <th className="py-2.5 pr-2 pl-5 2xl:pr-3">Correlativo / BL</th>
                  <th className="px-2 py-2.5 2xl:px-3">Buque / Viaje</th>
                  <th className="px-2 py-2.5 2xl:px-3">Consignatario</th>
                  <th className="px-2 py-2.5 2xl:px-3">Modalidad / Carga</th>
                  <th className="px-2 py-2.5 2xl:px-3">Trámite SENIAT</th>
                  <th className="px-2 py-2.5 2xl:px-3">Estatus</th>
                  <th className="py-2.5 pr-5 pl-2 text-right 2xl:pl-3">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {items.map((exp) => (
                  <tr
                    key={exp.id}
                    onClick={() => {
                      setSelectedExpedienteId(exp.id);
                    }}
                    className="group cursor-pointer transition-colors hover:bg-sub/40"
                  >
                    <td className="py-3 pr-2 pl-5 whitespace-nowrap 2xl:pr-3">
                      <span className="inline-block font-semibold tabular-nums text-t1 decoration-border-strong underline-offset-2 group-hover:underline">
                        {exp.correlative}
                      </span>
                      <span className="mt-0.5 block font-mono text-[0.65625rem] text-muted">
                        {exp.masterBl}
                      </span>
                    </td>
                    <td className="max-w-44 px-2 py-3 text-t2 2xl:max-w-52 2xl:px-3">
                      <span className="block truncate font-medium text-t1" title={exp.vesselName}>
                        {exp.vesselName}
                      </span>
                      <span
                        className="mt-0.5 block truncate text-[0.65625rem] text-muted"
                        title={`Viaje ${exp.voyageNumber} · ${exp.shippingLine}`}
                      >
                        Viaje {exp.voyageNumber} · {exp.shippingLine}
                      </span>
                    </td>
                    <td className="max-w-48 px-2 py-3 text-t2 2xl:max-w-56 2xl:px-3">
                      <span className="block truncate" title={exp.consigneeName}>
                        {exp.consigneeName}
                      </span>
                    </td>
                    <td className="px-2 py-3 whitespace-nowrap 2xl:px-3">
                      <span className="inline-flex items-center rounded-chip bg-sub px-2 py-0.5 text-[0.65625rem] font-semibold text-t2">
                        {exp.entryModality ? MODALITY_LABELS[exp.entryModality] : 'Por definir'} ·{' '}
                        {CARGO_LABELS[exp.cargoType]}
                        {exp.cargoType === 'CONSOLIDATED' ? ` (${exp.houseBlsCount} HBL)` : ''}
                      </span>
                    </td>
                    <td className="px-2 py-3 whitespace-nowrap tabular-nums text-t2 2xl:px-3">
                      {exp.seniatRequestNumber ?? <span className="text-t3">Pendiente</span>}
                    </td>
                    <td className="px-2 py-3 whitespace-nowrap 2xl:px-3">
                      <span className="inline-flex items-center rounded-chip bg-act px-2 py-0.5 text-[0.65625rem] font-semibold text-t1">
                        {STATUS_LABELS[exp.status]}
                      </span>
                    </td>
                    <td className="py-3 pr-5 pl-2 text-right whitespace-nowrap 2xl:pl-3">
                      <button
                        type="button"
                        aria-label={`Ver detalle de ${exp.correlative}`}
                        title="Ver detalle del expediente"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedExpedienteId(exp.id);
                        }}
                        className="inline-flex size-8 items-center justify-center rounded-ctrl text-muted transition-colors hover:bg-sub hover:text-t1 group-hover:text-t1"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalCount > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-[0.6875rem] text-muted">
            <span className="tabular-nums">
              Página <strong className="text-t1">{pageNumber}</strong> · Mostrando{' '}
              <strong className="text-t1">{formatInt(items.length)}</strong> de{' '}
              <strong className="text-t1">{formatInt(totalCount)}</strong> expedientes
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!hasPrevious || expedientesQuery.isFetching}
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
                disabled={!hasNext || expedientesQuery.isFetching}
                onClick={() => {
                  if (page?.nextCursor) {
                    setCursorStack((prev) => [...prev, page.nextCursor!]);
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

      {/* Modal Nuevo Expediente estilo prototipo */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Abrir Nuevo Expediente"
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65"
        >
          <div className="flex w-full max-w-115 flex-col gap-3.5 rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-t1">Abrir Nuevo Expediente</h3>
              <button
                type="button"
                aria-label="Cerrar modal"
                onClick={() => {
                  setModalOpen(false);
                }}
                className="rounded-ctrl p-1 text-t2 hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                void onSubmit(e);
              }}
              className="flex flex-col gap-2.5"
              noValidate
            >
              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Número de BL
                </label>
                <input
                  {...register('masterBl')}
                  placeholder="MSCU12345678"
                  className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                />
                {errors.masterBl && (
                  <p className="mt-0.5 text-[0.6875rem] text-red-700 dark:text-red-400">
                    {errors.masterBl.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="relative">
                  <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">Buque</label>
                  <input
                    {...register('vesselName')}
                    autoComplete="off"
                    onFocus={() => {
                      setVesselDropdownOpen(true);
                    }}
                    onBlur={() => {
                      window.setTimeout(() => {
                        setVesselDropdownOpen(false);
                      }, 150);
                    }}
                    placeholder="Buscar o escribir buque (ej. MSC ANNA)"
                    className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs uppercase text-t1"
                  />
                  {vesselDropdownOpen && filteredVessels.length > 0 && (
                    <ul
                      role="listbox"
                      aria-label="Buques sugeridos"
                      className="absolute right-0 left-0 z-30 mt-1 max-h-44 overflow-y-auto rounded-ctrl border border-border-strong bg-card p-1 shadow-lg"
                    >
                      {filteredVessels.slice(0, 12).map((v) => (
                        <li key={v}>
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setValue('vesselName', v, { shouldValidate: true });
                              setVesselDropdownOpen(false);
                            }}
                            className="flex w-full items-center rounded-ctrl px-2.5 py-1.5 text-left text-xs font-medium text-t1 transition-colors hover:bg-sub"
                          >
                            {v}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {errors.vesselName && (
                    <p className="mt-0.5 text-[0.6875rem] text-red-700 dark:text-red-400">
                      {errors.vesselName.message}
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">Viaje</label>
                  <input
                    {...register('voyageNumber')}
                    placeholder="V420"
                    className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                  />
                  {errors.voyageNumber && (
                    <p className="mt-0.5 text-[0.6875rem] text-red-700 dark:text-red-400">
                      {errors.voyageNumber.message}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">Naviera</label>
                <input
                  {...register('shippingLine')}
                  placeholder="MSC Venezuela"
                  className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                />
                {errors.shippingLine && (
                  <p className="mt-0.5 text-[0.6875rem] text-red-700 dark:text-red-400">
                    {errors.shippingLine.message}
                  </p>
                )}
              </div>

              <div className={`grid gap-2.5 ${isCustomsAgent ? 'grid-cols-1' : 'grid-cols-2'}`}>
                {!isCustomsAgent && (
                  <div>
                    <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                      Modalidad de ingreso
                    </label>
                    <Controller
                      control={control}
                      name="entryModality"
                      render={({ field }) => (
                        <Select
                          aria-label="Modalidad de ingreso"
                          value={field.value}
                          onChange={field.onChange}
                          options={[
                            { value: 'VESSEL_SIDE', label: 'Costado de Buque' },
                            { value: 'AGD_TRANSFER', label: 'Transferencia' },
                          ]}
                          className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                        />
                      )}
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                    Tipo de carga
                  </label>
                  <Controller
                    control={control}
                    name="cargoType"
                    render={({ field }) => (
                      <Select
                        aria-label="Tipo de carga"
                        value={field.value}
                        onChange={field.onChange}
                        options={[
                          { value: 'FULL', label: 'Full' },
                          { value: 'CONSOLIDATED', label: 'Consolidada' },
                        ]}
                        className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                      />
                    )}
                  />
                </div>
              </div>

              {!defaultWarehouseId && warehouses.length > 0 && (
                <div>
                  <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                    Sede / Almacén
                  </label>
                  <Controller
                    control={control}
                    name="warehouseId"
                    render={({ field }) => (
                      <Select
                        aria-label="Sede o Almacén"
                        value={
                          field.value && field.value.length > 0
                            ? field.value
                            : (warehouses[0]?.id ?? '')
                        }
                        onChange={field.onChange}
                        options={warehouses.map((w) => ({
                          value: w.id,
                          label: `${w.code} · ${w.name}`,
                        }))}
                        className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                      />
                    )}
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Consignatario principal
                </label>
                <input
                  {...register('consigneeName')}
                  placeholder="Importadora Caracas C.A."
                  className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                />
                {errors.consigneeName && (
                  <p className="mt-0.5 text-[0.6875rem] text-red-700 dark:text-red-400">
                    {errors.consigneeName.message}
                  </p>
                )}
              </div>

              {createMutation.isError && (
                <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-[0.6875rem] text-t1">
                  {createMutation.error instanceof ApiProblemError
                    ? createMutation.error.detail
                    : 'No fue posible crear el expediente.'}
                </div>
              )}

              <div className="mt-1 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                  }}
                  className="h-9 rounded-ctrl border border-border-strong bg-card px-3.5 text-xs font-semibold text-t1 hover:bg-sub"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="h-9 rounded-ctrl border border-t1 bg-t1 px-4 text-xs font-semibold text-card hover:opacity-90 disabled:opacity-60"
                >
                  {createMutation.isPending ? 'Guardando...' : 'Crear Expediente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal Detalle de Expediente */}
      {selectedExpedienteId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Detalle de Expediente"
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65"
          onClick={() => {
            setSelectedExpedienteId(null);
          }}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-160 flex-col gap-4 overflow-y-auto rounded-card border border-border-strong bg-card p-5 shadow-lg"
            onClick={(e) => {
              e.stopPropagation();
            }}
          >
            <div className="flex items-start justify-between gap-3 border-b border-hairline pb-3">
              <div>
                <h3 className="text-sm font-semibold text-t1">
                  {detailQuery.data?.correlative ?? 'Cargando expediente...'}
                </h3>
                {detailQuery.data && (
                  <p className="mt-0.5 text-[0.6875rem] text-muted">
                    BL: {detailQuery.data.masterBl} ·{' '}
                    {detailQuery.data.entryModality
                      ? MODALITY_LABELS[detailQuery.data.entryModality]
                      : 'Modalidad por definir'}{' '}
                    · {CARGO_LABELS[detailQuery.data.cargoType]}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Cerrar detalle de expediente"
                onClick={() => {
                  setSelectedExpedienteId(null);
                }}
                className="rounded-ctrl p-1 text-t2 hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {detailQuery.isLoading ? (
              <ListSkeleton rows={4} />
            ) : detailQuery.isError || !detailQuery.data ? (
              <div className="rounded-ctrl bg-sub px-3 py-2 text-xs text-t1">
                {detailQuery.error instanceof ApiProblemError
                  ? detailQuery.error.detail
                  : 'No se pudo cargar el detalle del expediente.'}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 rounded-ctrl border border-hairline bg-canvas p-3 text-xs sm:grid-cols-3">
                  <div>
                    <span className="block text-[0.625rem] text-muted">Consignatario</span>
                    <strong className="font-semibold text-t1">
                      {detailQuery.data.consigneeName}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[0.625rem] text-muted">Buque / Viaje</span>
                    <strong className="font-semibold text-t1">
                      {detailQuery.data.vesselName} ({detailQuery.data.voyageNumber})
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[0.625rem] text-muted">Naviera</span>
                    <strong className="font-semibold text-t1">
                      {detailQuery.data.shippingLine}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[0.625rem] text-muted">Estatus</span>
                    <span className="mt-0.5 inline-flex rounded-chip bg-act px-2 py-0.5 text-[0.625rem] font-semibold text-t1">
                      {STATUS_LABELS[detailQuery.data.status]}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[0.625rem] text-muted">Trámite SENIAT</span>
                    <strong className="font-semibold text-t1">
                      {detailQuery.data.seniatRequestNumber ?? 'Pendiente'}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[0.625rem] text-muted">Modalidad de ingreso</span>
                    {!isCustomsAgent ? (
                      <Select
                        aria-label="Definir modalidad de ingreso"
                        value={detailQuery.data.entryModality ?? ''}
                        disabled={updateModalityMutation.isPending}
                        onChange={(val) => {
                          if (val === 'VESSEL_SIDE' || val === 'AGD_TRANSFER') {
                            updateModalityMutation.mutate({
                              id: detailQuery.data.id,
                              entryModality: val,
                            });
                          }
                        }}
                        options={[
                          ...(detailQuery.data.entryModality
                            ? []
                            : [{ value: '', label: 'Por definir' }]),
                          { value: 'VESSEL_SIDE', label: 'Costado de Buque' },
                          { value: 'AGD_TRANSFER', label: 'Transferencia' },
                        ]}
                        className="mt-0.5 h-7 w-full rounded-ctrl border border-border-strong bg-canvas px-2 text-[0.6875rem] font-semibold text-t1"
                      />
                    ) : (
                      <strong className="font-semibold text-t1">
                        {detailQuery.data.entryModality
                          ? MODALITY_LABELS[detailQuery.data.entryModality]
                          : 'Por definir'}
                      </strong>
                    )}
                  </div>
                  <div>
                    <span className="block text-[0.625rem] text-muted">Creado</span>
                    <strong className="font-semibold text-t1">
                      {new Date(detailQuery.data.createdAt).toLocaleDateString('es-VE')}
                    </strong>
                  </div>
                </div>

                <div>
                  <h4 className="mb-2 text-xs font-semibold text-t1">
                    Contenedores asociados ({(detailContainersQuery.data?.items ?? []).length})
                  </h4>
                  {detailContainersQuery.isLoading ? (
                    <ListSkeleton rows={2} />
                  ) : (detailContainersQuery.data?.items ?? []).length === 0 ? (
                    <p className="rounded-ctrl bg-sub px-3 py-3 text-xs text-t2">
                      Aún no hay contenedores asociados a este expediente.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {(detailContainersQuery.data?.items ?? []).map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between rounded-ctrl border border-hairline bg-canvas px-3 py-2 text-xs"
                        >
                          <div>
                            <strong className="font-semibold text-t1">{c.siglas}</strong>
                            <span className="ml-2 text-[0.6875rem] text-muted">
                              Precinto: {c.expectedSealCode}
                            </span>
                          </div>
                          <span className="rounded-chip bg-sub px-2 py-0.5 text-[0.625rem] font-semibold text-t2">
                            {CONTAINER_STATUS_LABELS[c.status]}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Documentos adjuntos */}
                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-t1">
                      Documentos adjuntos ({(attachmentsQuery.data ?? []).length})
                    </h4>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Select
                        aria-label="Tipo de documento"
                        value={docKind}
                        onChange={(val) => {
                          setDocKind(val as DocumentKind);
                        }}
                        options={(Object.keys(DOCUMENT_KIND_LABELS) as DocumentKind[]).map(
                          (kind) => ({
                            value: kind,
                            label: DOCUMENT_KIND_LABELS[kind],
                          }),
                        )}
                        className="h-8 rounded-ctrl border border-border-strong bg-canvas px-2.5 text-[0.6875rem] text-t1"
                      />
                    </div>
                  </div>

                  <FileDropZone
                    onFileSelect={(file) => {
                      if (selectedExpedienteId) {
                        uploadAttachmentMutation.mutate({
                          expedienteId: selectedExpedienteId,
                          documentKind: docKind,
                          file,
                        });
                      }
                    }}
                    onClickBrowse={() => {
                      attachmentPicker.open();
                    }}
                    isUploading={uploadAttachmentMutation.isPending}
                    uploadingText="Subiendo documento..."
                    label="Subir archivo (PDF, PNG, JPG, Excel)"
                    icon={<Upload className="h-3.5 w-3.5 text-t2" />}
                    className="mb-3"
                  />
                  {attachmentPicker.input}

                  {uploadError && (
                    <p className="mb-2 rounded-ctrl border border-red-300 bg-red-50 px-3 py-2 text-[0.6875rem] text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
                      {uploadError}
                    </p>
                  )}

                  {attachmentsQuery.isLoading ? (
                    <ListSkeleton rows={2} />
                  ) : (attachmentsQuery.data ?? []).length === 0 ? (
                    <p className="rounded-ctrl bg-sub px-3 py-3 text-xs text-t2">
                      Aún no hay documentos cargados.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {(attachmentsQuery.data ?? []).map((att) => (
                        <div
                          key={att.id}
                          className="flex items-center justify-between rounded-ctrl border border-hairline bg-canvas px-3 py-2 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <FileText className="h-3.5 w-3.5 shrink-0 text-muted" />
                            <div className="min-w-0">
                              <strong className="block truncate font-semibold text-t1">
                                {att.fileName}
                              </strong>
                              <span className="block text-[0.625rem] text-muted">
                                {DOCUMENT_KIND_LABELS[att.documentKind] ?? att.documentKind} ·{' '}
                                {Math.max(1, Math.round(att.sizeBytes / 1024))} KB
                              </span>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="text-[0.625rem] text-muted">
                              {new Date(att.createdAt).toLocaleDateString('es-VE')}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                void (async () => {
                                  setUploadError(null);
                                  try {
                                    await openAttachment(att.id);
                                  } catch (err: unknown) {
                                    setUploadError(
                                      err instanceof ApiProblemError
                                        ? err.detail
                                        : err instanceof Error
                                          ? err.message
                                          : 'No fue posible abrir el documento adjunto.',
                                    );
                                  }
                                })();
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2 text-[0.625rem] font-semibold text-t1 hover:bg-sub"
                            >
                              <Eye className="h-3 w-3" />
                              <span>Ver</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {detailQuery.data.houseBls.length > 0 && (
                  <div>
                    <h4 className="mb-2 text-xs font-semibold text-t1">
                      House BL ({detailQuery.data.houseBls.length})
                    </h4>
                    <div className="flex flex-col gap-1.5">
                      {detailQuery.data.houseBls.map((hbl) => (
                        <div
                          key={hbl.id}
                          className="flex items-center justify-between rounded-ctrl border border-hairline bg-canvas px-3 py-2 text-xs"
                        >
                          <div>
                            <strong className="font-semibold text-t1">{hbl.houseBlNumber}</strong>
                            <span className="ml-2 text-[0.6875rem] text-muted">
                              {hbl.consigneeName}
                            </span>
                          </div>
                          {hbl.description && (
                            <span className="text-[0.6875rem] text-t2">{hbl.description}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
      {/* Modal Solicitud Consolidada por Buque para SENIAT (RF-02) */}
      {consolidatedOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65"
        >
          <div className="flex max-h-[86vh] w-full max-w-4xl flex-col gap-3 rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-t1">
                  Solicitud Consolidada de Servicios · SENIAT
                </h3>
                <p className="text-[0.6875rem] text-muted">
                  Selecciona un buque y viaje para generar el listado consolidado de contenedores.
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar solicitud consolidada"
                onClick={() => {
                  setConsolidatedOpen(false);
                }}
                className="rounded-ctrl p-1 text-muted hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {consolidatedGroupsQuery.isLoading ? (
              <TableSkeleton rows={5} columns={5} />
            ) : consolidatedGroupsQuery.isError ? (
              <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-xs text-t1">
                {consolidatedGroupsQuery.error instanceof ApiProblemError
                  ? consolidatedGroupsQuery.error.detail
                  : 'No se pudieron cargar los buques consolidados (requiere rol Operaciones o Administración).'}
              </div>
            ) : !selectedVesselGroup ? (
              <div className="flex-1 overflow-y-auto rounded-ctrl border border-hairline">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-hairline bg-sub/50 text-left text-[0.625rem] font-semibold text-muted">
                      <th className="px-3 py-2">Buque</th>
                      <th className="px-3 py-2">Viaje</th>
                      <th className="px-3 py-2">Naviera</th>
                      <th className="px-3 py-2 text-right">Expedientes</th>
                      <th className="px-3 py-2 text-right">Contenedores</th>
                      <th className="px-3 py-2 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(consolidatedGroupsQuery.data ?? []).map((g) => (
                      <tr
                        key={`${g.vesselName}-${g.voyageNumber}-${g.shippingLine}`}
                        className="border-b border-hairline last:border-b-0 hover:bg-sub/40"
                      >
                        <td className="px-3 py-2.5 font-semibold text-t1">{g.vesselName}</td>
                        <td className="px-3 py-2.5 text-t2">{g.voyageNumber}</td>
                        <td className="px-3 py-2.5 text-t2">{g.shippingLine}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-t1">
                          {formatInt(g.expedientesCount)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-t1">
                          {formatInt(g.containersCount)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedVesselGroup(g);
                            }}
                            className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-t1 bg-t1 px-2.5 text-[0.65625rem] font-semibold text-card hover:opacity-90"
                          >
                            <span>Generar listado</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-ctrl bg-sub px-3 py-2 text-xs">
                  <div>
                    <strong className="text-t1">{selectedVesselGroup.vesselName}</strong> · Viaje{' '}
                    <strong className="text-t1">{selectedVesselGroup.voyageNumber}</strong> ·{' '}
                    <span className="text-t2">{selectedVesselGroup.shippingLine}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedVesselGroup(null);
                        setBatchSeniatInput('');
                      }}
                      className="h-7 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 hover:bg-sub"
                    >
                      Cambiar buque
                    </button>
                    <button
                      type="button"
                      disabled={(consolidatedContainersQuery.data ?? []).length === 0}
                      onClick={() => {
                        const rows = consolidatedContainersQuery.data ?? [];
                        downloadCsvFile(
                          `solicitud-consolidada-${selectedVesselGroup.vesselName}-${selectedVesselGroup.voyageNumber}.csv`,
                          [
                            'Correlativo',
                            'Master BL',
                            'Consignatario',
                            'Tipo Carga',
                            'Trámite SENIAT',
                            'Siglas Contenedor',
                            'Precinto BL',
                          ],
                          rows.map((r) => [
                            r.correlative,
                            r.masterBl,
                            r.consigneeName,
                            r.cargoType === 'FULL' ? 'Full' : 'Consolidada',
                            r.seniatRequestNumber ?? 'Pendiente',
                            r.siglas ?? 'Sin contenedor',
                            r.expectedSealCode ?? '—',
                          ]),
                        );
                      }}
                      className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 hover:bg-sub disabled:opacity-40"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>CSV</span>
                    </button>
                    <button
                      type="button"
                      disabled={(consolidatedContainersQuery.data ?? []).length === 0}
                      onClick={() => {
                        const rows = consolidatedContainersQuery.data ?? [];
                        printListDocument({
                          title: 'Solicitud Consolidada de Servicios — SENIAT',
                          subtitle: `Buque: ${selectedVesselGroup.vesselName} · Viaje: ${selectedVesselGroup.voyageNumber} · Naviera: ${selectedVesselGroup.shippingLine}`,
                          meta: [
                            {
                              label: 'Expedientes',
                              value: formatInt(selectedVesselGroup.expedientesCount),
                            },
                            {
                              label: 'Contenedores',
                              value: formatInt(selectedVesselGroup.containersCount),
                            },
                          ],
                          headers: [
                            '#',
                            'Expediente',
                            'Master BL',
                            'Consignatario',
                            'Contenedor',
                            'Precinto BL',
                            'Trámite SENIAT',
                          ],
                          rows: rows.map((r, idx) => [
                            idx + 1,
                            r.correlative,
                            r.masterBl,
                            r.consigneeName,
                            r.siglas ?? '—',
                            r.expectedSealCode ?? '—',
                            r.seniatRequestNumber ?? 'Pendiente',
                          ]),
                        });
                      }}
                      className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-t1 bg-t1 px-2.5 text-[0.6875rem] font-semibold text-card hover:opacity-90 disabled:opacity-40"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Imprimir Solicitud</span>
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto rounded-ctrl border border-hairline">
                  <div className="flex flex-wrap items-center gap-2 rounded-ctrl border border-hairline bg-canvas px-3 py-2 text-xs">
                    <span className="text-[0.6875rem] font-semibold text-t2">
                      Sello / Trámite SENIAT (RF-03):
                    </span>
                    <input
                      type="text"
                      value={batchSeniatInput}
                      onChange={(e) => {
                        setBatchSeniatInput(e.target.value);
                      }}
                      placeholder="Ej. SENIAT-2026-0045"
                      className="h-7.5 min-w-44 flex-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-xs uppercase text-t1"
                    />
                    <button
                      type="button"
                      disabled={batchSeniatMutation.isPending || batchSeniatInput.trim().length < 3}
                      onClick={() => {
                        batchSeniatMutation.mutate({
                          vesselName: selectedVesselGroup.vesselName,
                          voyageNumber: selectedVesselGroup.voyageNumber,
                          seniatRequestNumber: batchSeniatInput.trim(),
                        });
                      }}
                      className="h-7.5 rounded-ctrl border border-t1 bg-t1 px-3 text-[0.6875rem] font-semibold text-card hover:opacity-90 disabled:opacity-40"
                    >
                      {batchSeniatMutation.isPending ? 'Aplicando...' : 'Aplicar al buque'}
                    </button>
                  </div>

                  {consolidatedContainersQuery.isLoading ? (
                    <div className="p-3">
                      <TableSkeleton rows={5} columns={5} />
                    </div>
                  ) : (
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-hairline bg-sub/50 text-left text-[0.625rem] font-semibold text-muted">
                          <th className="px-3 py-2">Expediente / MBL</th>
                          <th className="px-3 py-2">Consignatario</th>
                          <th className="px-3 py-2">Contenedor</th>
                          <th className="px-3 py-2">Precinto BL</th>
                          <th className="px-3 py-2">Trámite SENIAT</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(consolidatedContainersQuery.data ?? []).map((r, idx) => (
                          <tr
                            key={`${r.expedienteId}-${r.containerId ?? String(idx)}`}
                            className="border-b border-hairline last:border-b-0 hover:bg-sub/40"
                          >
                            <td className="px-3 py-2">
                              <span className="block font-semibold text-t1">{r.correlative}</span>
                              <span className="text-[0.625rem] text-muted">{r.masterBl}</span>
                            </td>
                            <td className="px-3 py-2 text-t2">{r.consigneeName}</td>
                            <td className="px-3 py-2 font-semibold text-t1">{r.siglas ?? '—'}</td>
                            <td className="px-3 py-2 text-t2">{r.expectedSealCode ?? '—'}</td>
                            <td className="px-3 py-2 text-t2">
                              {r.seniatRequestNumber ?? 'Pendiente'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
