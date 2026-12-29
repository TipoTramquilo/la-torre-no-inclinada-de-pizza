import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  DollarSign,
  Eye,
  Lock,
  PenLine,
  Plus,
  Printer,
  Search,
  Upload,
  X,
} from 'lucide-react';
import type {
  ContainerContract,
  ContainersPageContract,
  ContainerStatus,
  SealingActContract,
  ServiceSheetContract,
  ServiceSheetsPageContract,
  ServiceSheetsPageSummaryContract,
  ServiceSheetStatus,
  SignatureRole,
  YardServiceCatalogItemContract,
} from '@almacen/contracts';
import { formatInt, formatMoney } from '@/shared/format/number';
import { useFilePicker } from '@/shared/ui/use-file-picker';
import { TextShimmerWave } from '@/shared/ui/TextShimmerWave';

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
import { apiClient } from '@/shared/http/http-client';
import { KpiStrip } from '@/shared/ui/KpiStrip';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { Select } from '@/shared/ui/Select';
import { TableSkeleton } from '@/shared/ui/Skeleton';
import { openAttachment, openOfficialPdf } from '@/shared/http/open-official-pdf';
import { ApiProblemError, getErrorMessage } from '@/shared/http/api-problem-error';

const STATUS_LABELS: Record<ServiceSheetStatus, string> = {
  OPEN: 'Abierta (0/3)',
  PARTIALLY_SIGNED: 'Firmas en Curso',
  SIGNED: 'Firmada (3/3)',
};

const SIGNATURE_META: ReadonlyArray<{
  role: SignatureRole;
  label: string;
  field: 'signedBySeniatAt' | 'signedByAgentAt' | 'signedByYardAt';
}> = [
  { role: 'SENIAT', label: 'SENIAT', field: 'signedBySeniatAt' },
  { role: 'CUSTOMS_AGENT', label: 'Agente', field: 'signedByAgentAt' },
  { role: 'YARD_SUPERVISOR', label: 'Patio', field: 'signedByYardAt' },
];

export function YardServicesView({
  isAuthenticated,
  defaultWarehouseId = '',
  canManageCatalog = false,
  onOpenCatalogAdmin,
}: {
  isAuthenticated: boolean;
  defaultWarehouseId?: string;
  canManageCatalog?: boolean;
  onOpenCatalogAdmin?: () => void;
}) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ServiceSheetStatus | 'ALL'>('ALL');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const [cachedSummary, setCachedSummary] = useState<ServiceSheetsPageSummaryContract | undefined>(
    undefined,
  );
  const currentCursor = cursorStack.at(-1);
  const [showPicker, setShowPicker] = useState(false);
  const [selectedContainerId, setSelectedContainerId] = useState('');
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [registerFeedback, setRegisterFeedback] = useState<string | null>(null);
  const [sealingOpen, setSealingOpen] = useState(false);
  const [sealContainerId, setSealContainerId] = useState('');
  const [previousSealCode, setPreviousSealCode] = useState('');
  const [newSealCode, setNewSealCode] = useState('');
  const [sealReason, setSealReason] = useState('Reconocimiento aduanero');

  const [actionError, setActionError] = useState<string | null>(null);
  const [draggingSheetId, setDraggingSheetId] = useState<string | null>(null);
  const [containerSearch, setContainerSearch] = useState('');
  const [debouncedContainerSearch, setDebouncedContainerSearch] = useState('');
  const [cachedSelectedContainer, setCachedSelectedContainer] = useState<ContainerContract | null>(
    null,
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedContainerSearch(containerSearch.trim());
    }, 300);
    return () => {
      window.clearTimeout(timer);
    };
  }, [containerSearch]);

  const containersQuery = useQuery({
    queryKey: ['containers', 'selector', debouncedContainerSearch],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ limit: '50' });
      if (debouncedContainerSearch) {
        params.set('search', debouncedContainerSearch);
      }
      return apiClient.get<ContainersPageContract>(`/containers?${params.toString()}`, signal);
    },
    enabled: isAuthenticated && (showPicker || sealingOpen),
    retry: false,
  });

  const containers = useMemo(() => {
    const fetched = containersQuery.data?.items ?? [];
    if (cachedSelectedContainer && !fetched.some((c) => c.id === cachedSelectedContainer.id)) {
      return [cachedSelectedContainer, ...fetched];
    }
    return fetched;
  }, [containersQuery.data?.items, cachedSelectedContainer]);
  const selectedContainer = containers.find((c) => c.id === selectedContainerId);
  const effectiveCatalogWarehouseId = selectedContainer?.warehouseId ?? defaultWarehouseId;

  const openSheetQuery = useQuery({
    queryKey: ['yard-services', 'open-sheet', selectedContainerId, selectedContainer?.siglas ?? ''],
    queryFn: async ({ signal }) => {
      if (!selectedContainer) return null;
      const res = await apiClient.get<ServiceSheetsPageContract>(
        `/yard-services/sheets?search=${encodeURIComponent(selectedContainer.siglas)}&limit=10`,
        signal,
      );
      return (
        res.items.find((s) => s.containerId === selectedContainerId && s.status !== 'SIGNED') ??
        null
      );
    },
    enabled: isAuthenticated && showPicker && Boolean(selectedContainer),
    retry: false,
  });

  const openSheet = openSheetQuery.data ?? null;
  const initialServiceIds = useMemo(
    () =>
      (openSheet?.items ?? [])
        .map((i) => i.catalogServiceId)
        .filter((id): id is string => Boolean(id)),
    [openSheet],
  );

  useEffect(() => {
    if (!selectedContainerId) {
      setSelectedServiceIds([]);
      return;
    }
    if (!openSheetQuery.isFetching) {
      setSelectedServiceIds(initialServiceIds);
    }
  }, [selectedContainerId, openSheetQuery.isFetching, initialServiceIds]);
  const catalogQuery = useQuery({
    queryKey: ['yard-services', 'catalog', 'active', effectiveCatalogWarehouseId || 'default'],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      if (effectiveCatalogWarehouseId) {
        params.set('warehouseId', effectiveCatalogWarehouseId);
      }
      const suffix = params.toString() ? `?${params.toString()}` : '';
      return apiClient.get<YardServiceCatalogItemContract[]>(
        `/yard-services/catalog${suffix}`,
        signal,
      );
    },
    enabled: isAuthenticated && showPicker,
    retry: false,
  });

  const sealingActsQuery = useQuery({
    queryKey: ['yard-services', 'sealing-acts'],
    queryFn: ({ signal }) =>
      apiClient.get<SealingActContract[]>('/yard-services/sealing-acts', signal),
    enabled: isAuthenticated && sealingOpen,
    retry: false,
  });

  const createSealingActMutation = useMutation({
    mutationFn: () =>
      apiClient.post<SealingActContract>(
        '/yard-services/sealing-acts',
        {
          containerId: sealContainerId,
          previousSealCode: previousSealCode.trim().toUpperCase(),
          newSealCode: newSealCode.trim().toUpperCase(),
          reason: sealReason.trim(),
        },
        { idempotencyKey: crypto.randomUUID() },
      ),
    onSuccess: () => {
      setActionError(null);
      void qc.invalidateQueries({ queryKey: ['yard-services', 'sealing-acts'] });
      void qc.invalidateQueries({ queryKey: ['containers'] });
      setSealContainerId('');
      setPreviousSealCode('');
      setNewSealCode('');
    },
    onError: (err) => {
      setActionError(getErrorMessage(err, 'No se pudo emitir el acta de precintaje.'));
    },
  });

  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setCursorStack([]);
    }, 300);
    return () => {
      window.clearTimeout(id);
    };
  }, [search]);

  const sheetsQuery = useQuery({
    queryKey: [
      'yard-services',
      'sheets',
      statusFilter,
      sortOrder,
      debouncedSearch,
      currentCursor ?? 'first',
    ],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      params.set('limit', String(PAGE_SIZE));
      params.set('sortOrder', sortOrder);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (currentCursor) params.set('cursor', currentCursor);
      return apiClient.get<ServiceSheetsPageContract>(
        `/yard-services/sheets?${params.toString()}`,
        signal,
      );
    },
    placeholderData: keepPreviousData,
    enabled: isAuthenticated,
    retry: false,
  });

  useEffect(() => {
    if (sheetsQuery.data?.summary) {
      setCachedSummary(sheetsQuery.data.summary);
    }
  }, [sheetsQuery.data?.summary]);

  const activeCatalogServices = (catalogQuery.data ?? []).filter((c) => c.isActive);

  const toAddServiceIds = selectedServiceIds.filter((id) => !initialServiceIds.includes(id));
  const toRemoveServiceIds = initialServiceIds.filter((id) => !selectedServiceIds.includes(id));
  const hasServiceChanges = toAddServiceIds.length > 0 || toRemoveServiceIds.length > 0;

  const registerMutation = useMutation({
    mutationFn: async () => {
      const itemsToAdd = activeCatalogServices.filter((svc) => toAddServiceIds.includes(svc.id));

      for (const svc of itemsToAdd) {
        // Secuencial a propósito para que todos los servicios entren en la misma hoja abierta
        // oxlint-disable-next-line eslint/no-await-in-loop
        await apiClient.post<ServiceSheetContract>(
          '/yard-services/sheets',
          {
            warehouseId: svc.warehouseId,
            containerId: selectedContainerId,
            catalogServiceId: svc.id,
            quantity: 1,
          },
          {
            idempotencyKey: crypto.randomUUID(),
          },
        );
      }

      if (openSheet) {
        for (const catalogServiceId of toRemoveServiceIds) {
          // oxlint-disable-next-line eslint/no-await-in-loop
          await apiClient.request<void>(
            `/yard-services/sheets/${openSheet.id}/items/${catalogServiceId}`,
            { method: 'DELETE' },
          );
        }
      }

      return { added: itemsToAdd.length, removed: toRemoveServiceIds.length };
    },
    onSuccess: ({ added, removed }) => {
      setRegisterFeedback(`Hoja actualizada (${added} agregado(s), ${removed} eliminado(s)).`);
      void qc.invalidateQueries({ queryKey: ['yard-services'] });
    },
    onError: (err) => {
      setRegisterFeedback(
        err instanceof ApiProblemError ? err.detail : 'No se pudieron registrar los servicios.',
      );
    },
  });

  const togglePreset = (id: string) => {
    setRegisterFeedback(null);
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const [uploadedSheetAttachments, setUploadedSheetAttachments] = useState<Record<string, string>>(
    {},
  );
  const [uploadFeedback, setUploadFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const signMutation = useMutation({
    mutationFn: (payload: { sheetId: string; signatureRole: SignatureRole }) =>
      apiClient.request<ServiceSheetContract>(`/yard-services/sheets/${payload.sheetId}/sign`, {
        method: 'PATCH',
        body: { signatureRole: payload.signatureRole },
      }),
    onSuccess: () => {
      setActionError(null);
      void qc.invalidateQueries({ queryKey: ['yard-services'] });
    },
    onError: (err) => {
      setActionError(getErrorMessage(err, 'No se pudo registrar la firma en la hoja de servicio.'));
    },
  });

  const uploadSignedMutation = useMutation({
    mutationFn: async (payload: { sheet: ServiceSheetContract; file: File }) => {
      const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
      if (payload.file.size > MAX_UPLOAD_BYTES) {
        throw new Error('El archivo supera el límite permitido de 15 MB.');
      }

      let container: ContainerContract | undefined = containers.find(
        (c) => c.id === payload.sheet.containerId,
      );
      if (!container) {
        const pageRes = await apiClient.get<ContainersPageContract>(
          `/containers?search=${encodeURIComponent(payload.sheet.containerSiglas)}&limit=10`,
        );
        container = pageRes.items.find((c) => c.id === payload.sheet.containerId);
      }
      if (!container) {
        throw new Error('No se encontró el expediente asociado a este contenedor.');
      }

      const bytes = new Uint8Array(await payload.file.arrayBuffer());
      let binary = '';
      for (const byte of bytes) {
        binary += String.fromCodePoint(byte);
      }
      const contentBase64 = btoa(binary);

      const safeFileName = `HojaFirmada-${payload.sheet.sheetNumber}-${payload.file.name}`.slice(
        0,
        255,
      );
      const created = await apiClient.post<{ id: string }>(
        `/documents/expedientes/${container.expedienteId}/attachments`,
        {
          warehouseId: payload.sheet.warehouseId,
          documentKind: 'OTHER',
          fileName: safeFileName,
          contentBase64,
        },
      );

      return { sheetId: payload.sheet.id, attachmentId: created.id };
    },
    onMutate: () => {
      setUploadFeedback(null);
    },
    onSuccess: ({ sheetId, attachmentId }) => {
      setUploadedSheetAttachments((prev) => ({ ...prev, [sheetId]: attachmentId }));
      setUploadFeedback({
        kind: 'success',
        message: 'Hoja firmada subida correctamente como respaldo en el expediente.',
      });
    },
    onError: (err) => {
      let message = 'No se pudo subir la hoja firmada (usa PDF, JPG o PNG).';
      if (err instanceof ApiProblemError) {
        message =
          err.status === 413
            ? 'El archivo es demasiado grande para el servidor (máximo 15 MB).'
            : err.detail || err.title;
      } else if (err instanceof Error && err.message) {
        message = err.message;
      }
      setUploadFeedback({ kind: 'error', message });
    },
  });

  const signedFilePicker = useFilePicker<ServiceSheetContract>({
    accept: '.pdf,.png,.jpg,.jpeg',
    disabled: uploadSignedMutation.isPending,
    onSelect: (file, sheet) => {
      uploadSignedMutation.mutate({ sheet, file });
    },
  });

  const page = sheetsQuery.data;
  const items = page?.items ?? [];
  const summary = page?.summary ?? cachedSummary;
  const totalSheets = summary?.total ?? items.length;
  const signedSheets = summary?.signed ?? 0;
  const pendingSheets = summary?.pending ?? 0;
  const totalUsd = summary?.totalUsd ?? 0;
  const pageNumber = cursorStack.length + 1;
  const rangeStart = items.length === 0 ? 0 : cursorStack.length * PAGE_SIZE + 1;
  const rangeEnd = cursorStack.length * PAGE_SIZE + items.length;

  return (
    <div className="flex flex-col gap-4">
      {/* KPI Strip */}
      <KpiStrip
        items={[
          {
            id: 'total-sheets',
            label: 'Hojas de Servicios',
            icon: ClipboardList,
            value: formatInt(totalSheets),
            caption: 'Registro digital de patio',
            loading: sheetsQuery.isLoading && !summary,
          },
          {
            id: 'pending-sheets',
            label: 'Pendientes de Firma',
            icon: PenLine,
            value: formatInt(pendingSheets),
            caption: 'Requieren 3 firmas (SENIAT/Agente/Patio)',
            loading: sheetsQuery.isLoading && !summary,
          },
          {
            id: 'signed-sheets',
            label: 'Completadas (3/3)',
            icon: ClipboardCheck,
            value: formatInt(signedSheets),
            caption: 'Listas para preliquidación e impresión',
            loading: sheetsQuery.isLoading && !summary,
          },
          {
            id: 'total-usd',
            label: 'Servicios Proyectados',
            icon: DollarSign,
            value: formatMoney(totalUsd, 'USD', { decimals: 0 }),
            caption: 'Propios y terceros (USD)',
            loading: sheetsQuery.isLoading && !summary,
          },
        ]}
      />

      {/* Selector rápido de servicios prestados */}
      {showPicker && (
        <section className="rounded-card border border-border-strong bg-card p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-t1">Registrar servicios prestados</h2>
              <p className="text-[0.6875rem] text-muted">
                Selecciona el contenedor y marca con un clic los servicios realizados en patio.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowPicker(false);
                setRegisterFeedback(null);
              }}
              className="rounded-ctrl border border-border-strong bg-sub px-2.5 py-1 text-[0.6875rem] font-semibold text-t2 hover:text-t1"
            >
              Cerrar
            </button>
          </div>

          <div className="mb-3">
            <label
              htmlFor="yard-container-select"
              className="mb-1 block text-[0.6875rem] font-medium text-t2"
            >
              Contenedor
            </label>
            <Select
              id="yard-container-select"
              aria-label="Contenedor"
              value={selectedContainerId}
              searchable
              searchPlaceholder="Buscar contenedor por siglas..."
              onSearchChange={setContainerSearch}
              emptyMessage={
                containersQuery.isFetching
                  ? 'Buscando contenedores...'
                  : 'No se encontraron contenedores.'
              }
              onChange={(val) => {
                setSelectedContainerId(val);
                const found = containers.find((c) => c.id === val) ?? null;
                setCachedSelectedContainer(found);
                setSelectedServiceIds([]);
                setRegisterFeedback(null);
              }}
              placeholder={
                containersQuery.isLoading
                  ? 'Cargando contenedores...'
                  : containers.length === 0
                    ? 'No hay contenedores registrados todavía'
                    : 'Selecciona un contenedor...'
              }
              options={containers.map((c) => ({
                value: c.id,
                label: `${c.siglas} (${CONTAINER_STATUS_LABELS[c.status]})`,
              }))}
              className="h-9 w-full max-w-md rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
            />
          </div>

          <div className="mb-3">
            <span className="mb-1.5 block text-[0.6875rem] font-medium text-t2">
              Servicios del catálogo (clic para marcar)
            </span>
            {catalogQuery.isLoading ? (
              <div className="rounded-ctrl bg-sub px-3 py-4 text-xs text-muted">
                Cargando catálogo de servicios...
              </div>
            ) : catalogQuery.isError ? (
              <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-3 text-xs text-t1">
                {catalogQuery.error instanceof ApiProblemError
                  ? catalogQuery.error.detail
                  : 'No se pudo cargar el catálogo de servicios.'}
              </div>
            ) : activeCatalogServices.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-ctrl bg-sub px-3 py-4 text-xs text-t2">
                <span>No hay servicios activos configurados en el catálogo para esta sede.</span>
                {canManageCatalog && onOpenCatalogAdmin && (
                  <button
                    type="button"
                    onClick={onOpenCatalogAdmin}
                    className="rounded-ctrl border border-border-strong bg-card px-2.5 py-1 text-[0.6875rem] font-semibold text-t1 hover:bg-canvas"
                  >
                    Configurar servicios
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {activeCatalogServices.map((svc) => {
                  const active = selectedServiceIds.includes(svc.id);
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => {
                        togglePreset(svc.id);
                      }}
                      className={`flex items-start justify-between gap-2 rounded-ctrl border p-2.5 text-left transition-colors ${
                        active
                          ? 'border-border-strong bg-sub text-t1'
                          : 'border-hairline bg-canvas text-t2 hover:border-border-strong hover:bg-sub/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="block text-xs font-semibold leading-snug text-t1">
                          {svc.name}
                        </span>
                        <span className="mt-0.5 block text-[0.625rem] text-muted">
                          {svc.code} · {svc.providerType === 'OWN' ? 'Propio' : 'Tercero'} ·{' '}
                          {formatMoney(svc.priceUsd, 'USD', { decimals: 0 })}
                        </span>
                      </div>
                      <span
                        className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border ${
                          active
                            ? 'border-t1 bg-t1 text-card'
                            : 'border-border-strong bg-card text-transparent'
                        }`}
                      >
                        <Check className="h-3 w-3" />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
            <span className="text-[0.6875rem] text-muted">
              {selectedServiceIds.length} servicio(s) seleccionado(s)
            </span>
            <button
              type="button"
              disabled={!selectedContainerId || !hasServiceChanges || registerMutation.isPending}
              onClick={() => {
                registerMutation.mutate();
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-ctrl bg-t1 px-4 text-xs font-semibold text-card transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>
                {registerMutation.isPending
                  ? 'Guardando...'
                  : openSheet
                    ? 'Guardar cambios'
                    : 'Registrar servicios'}
              </span>
            </button>
          </div>

          {registerFeedback && (
            <p className="mt-2.5 rounded-ctrl bg-sub px-3 py-2 text-xs text-t1">
              {registerFeedback}
            </p>
          )}
        </section>
      )}

      {/* Tabla Hojas de Servicios + 3 Firmas */}
      <section className="surface-card rounded-card border border-hairline bg-card px-5 py-4">
        {uploadFeedback && (
          <div
            role={uploadFeedback.kind === 'error' ? 'alert' : 'status'}
            className={`mb-3 flex items-center justify-between gap-2 rounded-ctrl border px-3 py-2 text-xs font-medium ${
              uploadFeedback.kind === 'error'
                ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200'
                : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200'
            }`}
          >
            <span>{uploadFeedback.message}</span>
            <button
              type="button"
              onClick={() => {
                setUploadFeedback(null);
              }}
              className="text-[0.6875rem] font-semibold underline-offset-2 hover:underline"
            >
              Cerrar
            </button>
          </div>
        )}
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
                placeholder="Buscar hoja, siglas o servicio..."
                className="h-8 w-full rounded-ctrl border border-border-strong bg-canvas pr-3 pl-8 text-xs text-t1 placeholder:text-t3 focus:border-t1 sm:min-w-56 2xl:min-w-64"
              />
            </div>

            <SegmentedControl
              ariaLabel="Filtrar hojas de servicios por estatus"
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setCursorStack([]);
              }}
              options={[
                { value: 'ALL', label: 'Todas' },
                { value: 'OPEN', label: 'Abierta', badge: '0/3' },
                { value: 'PARTIALLY_SIGNED', label: 'Firmas en Curso' },
                { value: 'SIGNED', label: 'Firmada', badge: '3/3' },
              ]}
            />

            <Select
              aria-label="Ordenar hojas de servicios por fecha"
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
              onClick={() => {
                setSealingOpen(true);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-3 text-xs font-semibold text-t1 transition-colors hover:bg-sub"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Actas de Precintaje</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowPicker((prev) => !prev);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-t1 bg-t1 px-3 text-xs font-semibold text-card hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Registrar servicios</span>
            </button>
          </div>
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

        {!isAuthenticated ? (
          <div className="rounded-ctrl bg-sub px-3 py-4 text-center text-xs text-t2">
            Inicia sesión para gestionar Hojas de Servicios.
          </div>
        ) : sheetsQuery.isLoading || sheetsQuery.isPlaceholderData ? (
          <TableSkeleton rows={6} columns={6} />
        ) : sheetsQuery.isError ? (
          <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-xs text-t1">
            {sheetsQuery.error instanceof ApiProblemError
              ? sheetsQuery.error.detail
              : 'No se pudieron cargar las Hojas de Servicios.'}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-ctrl bg-sub px-3 py-6 text-center text-xs text-t2">
            No hay Hojas de Servicios registradas con los filtros actuales.
          </div>
        ) : (
          <div className="-mx-5 overflow-x-auto">
            <table className="table-bleed w-full text-xs">
              <thead>
                <tr className="text-left text-[0.625rem] font-semibold text-muted">
                  <th className="py-2.5 pr-2 pl-5 2xl:pr-3">Hoja / Contenedor</th>
                  <th className="px-2 py-2.5 2xl:px-3">Servicio / Proveedor</th>
                  <th className="py-2.5 pr-4 pl-2 text-right 2xl:pr-6 2xl:pl-3">Monto USD</th>
                  <th className="px-2 py-2.5 2xl:px-3">Firmas (3/3)</th>
                  <th className="px-2 py-2.5 2xl:px-3">Estatus</th>
                  <th className="py-2.5 pr-5 pl-2 text-right 2xl:pl-3">PDF</th>
                </tr>
              </thead>
              <tbody>
                {items.map((sheet) => (
                  <tr
                    key={sheet.id}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'copy';
                      if (!uploadSignedMutation.isPending) setDraggingSheetId(sheet.id);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        setDraggingSheetId((cur) => (cur === sheet.id ? null : cur));
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDraggingSheetId(null);
                      if (uploadSignedMutation.isPending) return;
                      const file = e.dataTransfer.files[0];
                      if (file) {
                        uploadSignedMutation.mutate({ sheet, file });
                      }
                    }}
                    className={`transition-colors ${
                      draggingSheetId === sheet.id
                        ? 'bg-sub/80 ring-1 ring-inset ring-t1'
                        : 'hover:bg-sub/40'
                    }`}
                  >
                    <td className="py-3 pr-2 pl-5 whitespace-nowrap 2xl:pr-3">
                      <span className="block font-semibold tabular-nums text-t1">
                        {sheet.sheetNumber}
                      </span>
                      <span className="mt-0.5 block text-[0.65625rem] tabular-nums text-muted">
                        {sheet.containerSiglas}
                      </span>
                    </td>
                    <td className="max-w-60 px-2 py-3 text-t2 2xl:max-w-72 2xl:px-3">
                      <div className="flex flex-col gap-1.5">
                        {(sheet.items ?? []).map((item) => (
                          <div key={item.id}>
                            <span className="block font-medium text-t1">
                              {item.serviceName}
                              {item.quantity > 1 ? ` ×${item.quantity}` : ''}
                            </span>
                            <span className="block text-[0.65625rem] text-muted">
                              {item.providerType === 'OWN' ? 'Propio' : 'Tercero'} ·{' '}
                              {item.providerName} ·{' '}
                              {formatMoney((item.quantity ?? 1) * (item.unitPriceUsd ?? 0), 'USD')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 pr-4 pl-2 text-right whitespace-nowrap font-semibold tabular-nums text-t1 2xl:pr-6 2xl:pl-3">
                      {formatMoney(sheet.totalUsd ?? 0, 'USD')}
                    </td>
                    <td className="px-2 py-3 2xl:px-3">
                      <div className="flex flex-wrap items-center gap-1">
                        {SIGNATURE_META.map((sig) => {
                          const signed = Boolean(sheet[sig.field]);
                          const isSigningThis =
                            signMutation.isPending &&
                            signMutation.variables?.sheetId === sheet.id &&
                            signMutation.variables?.signatureRole === sig.role;
                          return signed ? (
                            <span
                              key={sig.role}
                              className="inline-flex h-7 min-w-18 items-center justify-center gap-1 rounded-chip bg-act px-2 text-[0.65625rem] font-semibold whitespace-nowrap text-t1 transition-all duration-200"
                            >
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                              {sig.label}
                            </span>
                          ) : (
                            <button
                              key={sig.role}
                              type="button"
                              disabled={signMutation.isPending}
                              onClick={() => {
                                signMutation.mutate({
                                  sheetId: sheet.id,
                                  signatureRole: sig.role,
                                });
                              }}
                              className="inline-flex h-7 min-w-22 items-center justify-center rounded-ctrl border border-border-strong bg-card px-2 text-[0.65625rem] font-semibold whitespace-nowrap text-t2 transition-all duration-200 hover:bg-sub hover:text-t1 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {isSigningThis ? (
                                <TextShimmerWave
                                  className="font-mono text-[0.65625rem]"
                                  duration={0.9}
                                >
                                  Firmando...
                                </TextShimmerWave>
                              ) : (
                                <>Firmar {sig.label}</>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-2 py-3 whitespace-nowrap 2xl:px-3">
                      {(() => {
                        const signedCount =
                          Number(Boolean(sheet.signedBySeniatAt)) +
                          Number(Boolean(sheet.signedByAgentAt)) +
                          Number(Boolean(sheet.signedByYardAt));
                        const label =
                          sheet.status === 'PARTIALLY_SIGNED'
                            ? `Firmas en curso (${signedCount}/3)`
                            : STATUS_LABELS[sheet.status];
                        return (
                          <span className="inline-flex items-center rounded-chip bg-sub px-2 py-0.5 text-[0.65625rem] font-semibold tabular-nums text-t2">
                            {label}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="py-3 pr-5 pl-2 text-right 2xl:pl-3">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {(uploadedSheetAttachments[sheet.id] ?? sheet.signedAttachmentId) ? (
                          <button
                            type="button"
                            onClick={() => {
                              const attachmentId =
                                uploadedSheetAttachments[sheet.id] ?? sheet.signedAttachmentId;
                              if (!attachmentId) return;
                              void (async () => {
                                setActionError(null);
                                try {
                                  await openAttachment(attachmentId);
                                } catch (err: unknown) {
                                  setActionError(
                                    getErrorMessage(err, 'No fue posible abrir la hoja firmada.'),
                                  );
                                }
                              })();
                            }}
                            className="inline-flex h-8 w-[6.25rem] cursor-pointer items-center justify-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-2 text-[0.6875rem] font-semibold whitespace-nowrap text-t1 transition-colors hover:bg-sub 2xl:w-[6.5rem]"
                          >
                            <Eye className="h-3.5 w-3.5 shrink-0" />
                            <span>Ver firmada</span>
                          </button>
                        ) : (
                          <span
                            aria-hidden="true"
                            className="inline-flex h-8 w-[6.25rem] shrink-0 rounded-ctrl border border-dashed border-hairline bg-sub/25 2xl:w-[6.5rem]"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            void (async () => {
                              setActionError(null);
                              try {
                                await openOfficialPdf('SERVICE_SHEET', sheet.sheetNumber);
                              } catch (err: unknown) {
                                setActionError(
                                  getErrorMessage(
                                    err,
                                    'No fue posible descargar el PDF de la hoja de servicio.',
                                  ),
                                );
                              }
                            })();
                          }}
                          className="inline-flex h-8 w-[6.25rem] items-center justify-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-2 text-[0.6875rem] font-semibold whitespace-nowrap text-t1 transition-colors hover:bg-sub 2xl:w-[6.5rem]"
                        >
                          <Printer className="h-3.5 w-3.5 shrink-0" />
                          <span>Imprimir</span>
                        </button>
                        <button
                          type="button"
                          disabled={uploadSignedMutation.isPending}
                          onClick={() => {
                            signedFilePicker.open(sheet);
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            if (!uploadSignedMutation.isPending) setDraggingSheetId(sheet.id);
                          }}
                          onDragLeave={() => {
                            setDraggingSheetId((cur) => (cur === sheet.id ? null : cur));
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            setDraggingSheetId(null);
                            if (uploadSignedMutation.isPending) return;
                            const file = e.dataTransfer.files[0];
                            if (file) {
                              uploadSignedMutation.mutate({ sheet, file });
                            }
                          }}
                          title={
                            (uploadedSheetAttachments[sheet.id] ?? sheet.signedAttachmentId)
                              ? 'Arrastra o haz clic para reemplazar la copia firmada (PDF, JPG o PNG)'
                              : 'Arrastra o haz clic para subir copia firmada (PDF, JPG o PNG)'
                          }
                          className={`inline-flex h-8 w-[6.25rem] cursor-pointer items-center justify-center gap-1.5 rounded-ctrl border px-2 text-[0.6875rem] font-semibold whitespace-nowrap text-t1 transition-colors disabled:cursor-not-allowed disabled:opacity-50 2xl:w-[6.5rem] ${
                            draggingSheetId === sheet.id
                              ? 'border-dashed border-t1 bg-sub'
                              : 'border-border-strong bg-card hover:bg-sub'
                          }`}
                        >
                          {uploadSignedMutation.isPending &&
                          uploadSignedMutation.variables?.sheet.id === sheet.id ? (
                            <TextShimmerWave className="font-mono text-[0.65625rem]" duration={1}>
                              Subiendo...
                            </TextShimmerWave>
                          ) : draggingSheetId === sheet.id ? (
                            <span>Soltar aquí</span>
                          ) : (
                            <>
                              <Upload className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                {(uploadedSheetAttachments[sheet.id] ?? sheet.signedAttachmentId)
                                  ? 'Reemplazar'
                                  : 'Subir firmada'}
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {signedFilePicker.input}

        {isAuthenticated && items.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-[0.6875rem] text-muted">
            <span className="tabular-nums">
              Mostrando <strong className="text-t1">{rangeStart}</strong> a{' '}
              <strong className="text-t1">{rangeEnd}</strong> de{' '}
              <strong className="text-t1">{formatInt(totalSheets)}</strong> · Página{' '}
              <strong className="text-t1">{pageNumber}</strong>
              {sheetsQuery.isFetching ? ' · Actualizando…' : ''}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={cursorStack.length === 0 || sheetsQuery.isFetching}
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
                disabled={!page?.hasMore || !page.nextCursor || sheetsQuery.isFetching}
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

      {/* Modal Actas de Precintaje (RF-25) */}
      {sealingOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65">
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col gap-3 rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-t1">Actas de Precintaje</h3>
                <p className="text-[0.6875rem] text-muted">
                  Registra el nuevo precinto aportado por el agente aduanal tras reconocimiento e
                  imprime el Acta oficial.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSealingOpen(false);
                }}
                className="rounded-ctrl p-1 text-t2 hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 rounded-ctrl border border-hairline bg-canvas p-3 sm:grid-cols-2">
              <Select
                aria-label="Seleccionar contenedor para acta de precintaje"
                value={sealContainerId}
                onChange={(id) => {
                  setSealContainerId(id);
                  const found = containers.find((c) => c.id === id);
                  if (found) {
                    setPreviousSealCode(found.physicalSealCode ?? found.expectedSealCode);
                  }
                }}
                placeholder="Selecciona contenedor..."
                options={containers.map((c) => ({
                  value: c.id,
                  label: `${c.siglas} (Precinto actual: ${c.physicalSealCode ?? c.expectedSealCode})`,
                }))}
                className="h-8 rounded-ctrl border border-border-strong bg-card px-2.5 text-xs text-t1"
              />
              <input
                value={previousSealCode}
                onChange={(e) => {
                  setPreviousSealCode(e.target.value);
                }}
                placeholder="Precinto anterior"
                className="h-8 rounded-ctrl border border-border-strong bg-card px-2.5 text-xs uppercase text-t1"
              />
              <input
                value={newSealCode}
                onChange={(e) => {
                  setNewSealCode(e.target.value);
                }}
                placeholder="Nuevo precinto (agente aduanal)"
                className="h-8 rounded-ctrl border border-border-strong bg-card px-2.5 text-xs uppercase text-t1"
              />
              <div className="flex gap-2">
                <input
                  value={sealReason}
                  onChange={(e) => {
                    setSealReason(e.target.value);
                  }}
                  placeholder="Motivo"
                  className="h-8 flex-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-xs text-t1"
                />
                <button
                  type="button"
                  disabled={
                    createSealingActMutation.isPending ||
                    !sealContainerId ||
                    previousSealCode.trim().length < 3 ||
                    newSealCode.trim().length < 3
                  }
                  onClick={() => {
                    createSealingActMutation.mutate();
                  }}
                  className="h-8 rounded-ctrl border border-t1 bg-t1 px-3 text-xs font-semibold text-card disabled:opacity-50"
                >
                  Emitir Acta
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto rounded-ctrl border border-hairline">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-hairline bg-sub/50 text-left text-[0.625rem] text-muted">
                    <th className="px-3 py-2">Contenedor</th>
                    <th className="px-3 py-2">Precinto Anterior</th>
                    <th className="px-3 py-2">Nuevo Precinto</th>
                    <th className="px-3 py-2">Motivo</th>
                    <th className="px-3 py-2 text-right">PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {(sealingActsQuery.data ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-4 text-center text-muted">
                        Aún no hay Actas de Precintaje emitidas.
                      </td>
                    </tr>
                  ) : (
                    (sealingActsQuery.data ?? []).map((act) => (
                      <tr key={act.id} className="border-b border-hairline last:border-b-0">
                        <td className="px-3 py-2 font-semibold text-t1">
                          {act.containerSiglas ?? act.containerId}
                        </td>
                        <td className="px-3 py-2 text-t2">{act.previousSealCode}</td>
                        <td className="px-3 py-2 font-semibold text-t1">{act.newSealCode}</td>
                        <td className="px-3 py-2 text-t2">{act.reason}</td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              void (async () => {
                                setActionError(null);
                                try {
                                  await openOfficialPdf('SEALING_ACT', act.id);
                                } catch (err: unknown) {
                                  setActionError(
                                    getErrorMessage(
                                      err,
                                      'No fue posible descargar el PDF del acta de precintado.',
                                    ),
                                  );
                                }
                              })();
                            }}
                            className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2 text-[0.6875rem] font-semibold text-t1 hover:bg-sub"
                          >
                            <Printer className="h-3 w-3" />
                            <span>PDF</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
