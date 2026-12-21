import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  DollarSign,
  Lock,
  PenLine,
  Plus,
  Printer,
  Search,
  Settings2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ContainerContract,
  ContainersPageContract,
  ContainerStatus,
  SealingActContract,
  ServiceProviderType,
  ServiceSheetContract,
  ServiceSheetsPageContract,
  ServiceSheetsPageSummaryContract,
  ServiceSheetStatus,
  SignatureRole,
  YardServiceCatalogItemContract,
} from '@almacen/contracts';
import { formatInt, formatMoney } from '@/shared/format/number';

const PAGE_SIZE = 20;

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
import { TableSkeleton } from '@/shared/ui/Skeleton';
import { openOfficialPdf } from '@/shared/http/open-official-pdf';
import { ApiProblemError } from '@/shared/http/api-problem-error';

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

interface QuickServicePreset {
  id: string;
  name: string;
  providerType: ServiceProviderType;
  providerName: string;
  defaultPriceUsd: number;
}

const QUICK_SERVICES: ReadonlyArray<QuickServicePreset> = [
  {
    id: 'posicionamiento',
    name: 'Posicionamiento para reconocimiento',
    providerType: 'OWN',
    providerName: 'FNP Patio',
    defaultPriceUsd: 85,
  },
  {
    id: 'apertura',
    name: 'Apertura y cierre de contenedor',
    providerType: 'OWN',
    providerName: 'FNP Patio',
    defaultPriceUsd: 45,
  },
  {
    id: 'vaciado',
    name: 'Vaciado / desconsolidación de carga',
    providerType: 'OWN',
    providerName: 'FNP Patio',
    defaultPriceUsd: 160,
  },
  {
    id: 'montacargas',
    name: 'Uso de montacargas',
    providerType: 'OWN',
    providerName: 'FNP Patio',
    defaultPriceUsd: 65,
  },
  {
    id: 'cuadrilla',
    name: 'Cuadrilla / caleteros',
    providerType: 'THIRD_PARTY',
    providerName: 'Cuadrilla externa',
    defaultPriceUsd: 90,
  },
  {
    id: 'pesaje',
    name: 'Pesaje en romana',
    providerType: 'OWN',
    providerName: 'FNP Patio',
    defaultPriceUsd: 35,
  },
  {
    id: 'precintaje',
    name: 'Colocación de precinto de seguridad',
    providerType: 'OWN',
    providerName: 'FNP Patio',
    defaultPriceUsd: 25,
  },
  {
    id: 'reefer',
    name: 'Conexión eléctrica Reefer (día)',
    providerType: 'OWN',
    providerName: 'FNP Patio',
    defaultPriceUsd: 55,
  },
];

export function YardServicesView({ isAuthenticated }: { isAuthenticated: boolean }) {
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
  const [customServiceName, setCustomServiceName] = useState('');
  const [customPriceUsd, setCustomPriceUsd] = useState('0');
  const [customProviderType, setCustomProviderType] = useState<ServiceProviderType>('OWN');
  const [customProviderName, setCustomProviderName] = useState('FNP Patio');
  const [registerFeedback, setRegisterFeedback] = useState<string | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [newSvcCode, setNewSvcCode] = useState('');
  const [newSvcName, setNewSvcName] = useState('');
  const [newSvcProviderType, setNewSvcProviderType] = useState<ServiceProviderType>('OWN');
  const [newSvcProviderName, setNewSvcProviderName] = useState('FNP Patio');
  const [newSvcPriceUsd, setNewSvcPriceUsd] = useState('0');
  const [sealingOpen, setSealingOpen] = useState(false);
  const [sealContainerId, setSealContainerId] = useState('');
  const [previousSealCode, setPreviousSealCode] = useState('');
  const [newSealCode, setNewSealCode] = useState('');
  const [sealReason, setSealReason] = useState('Reconocimiento aduanero');

  const catalogQuery = useQuery({
    queryKey: ['yard-services', 'catalog', catalogOpen ? 'all' : 'active'],
    queryFn: ({ signal }) =>
      apiClient.get<YardServiceCatalogItemContract[]>(
        catalogOpen ? '/yard-services/catalog?includeInactive=true' : '/yard-services/catalog',
        signal,
      ),
    enabled: isAuthenticated && (showPicker || catalogOpen),
    retry: false,
  });

  const sealingActsQuery = useQuery({
    queryKey: ['yard-services', 'sealing-acts'],
    queryFn: ({ signal }) =>
      apiClient.get<SealingActContract[]>('/yard-services/sealing-acts', signal),
    enabled: isAuthenticated && sealingOpen,
    retry: false,
  });

  const createCatalogMutation = useMutation({
    mutationFn: () =>
      apiClient.post<YardServiceCatalogItemContract>('/yard-services/catalog', {
        code: newSvcCode.trim().toUpperCase(),
        name: newSvcName.trim(),
        providerType: newSvcProviderType,
        defaultProviderName: newSvcProviderName.trim(),
        priceUsd: Number(newSvcPriceUsd) || 0,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['yard-services', 'catalog'] });
      setNewSvcCode('');
      setNewSvcName('');
      setNewSvcPriceUsd('0');
    },
  });

  const toggleCatalogMutation = useMutation({
    mutationFn: (payload: { id: string; isActive: boolean }) =>
      apiClient.request<YardServiceCatalogItemContract>(`/yard-services/catalog/${payload.id}`, {
        method: 'PATCH',
        body: { isActive: payload.isActive },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['yard-services', 'catalog'] });
    },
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
      void qc.invalidateQueries({ queryKey: ['yard-services', 'sealing-acts'] });
      void qc.invalidateQueries({ queryKey: ['containers'] });
      setSealContainerId('');
      setPreviousSealCode('');
      setNewSealCode('');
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

  const containersQuery = useQuery({
    queryKey: ['containers', 'selector'],
    queryFn: ({ signal }) => apiClient.get<ContainersPageContract>('/containers?limit=100', signal),
    enabled: isAuthenticated && (showPicker || sealingOpen),
    retry: false,
  });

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

  const catalogPresets: ReadonlyArray<QuickServicePreset> =
    (catalogQuery.data ?? []).filter((c) => c.isActive).length > 0
      ? (catalogQuery.data ?? [])
          .filter((c) => c.isActive)
          .map((c) => ({
            id: c.id,
            name: c.name,
            providerType: c.providerType,
            providerName: c.defaultProviderName,
            defaultPriceUsd: c.priceUsd,
          }))
      : QUICK_SERVICES;

  const registerMutation = useMutation({
    mutationFn: async () => {
      const payloads: Array<{
        containerId: string;
        serviceName: string;
        providerType: ServiceProviderType;
        providerName: string;
        quantity: number;
        unitPriceUsd: number;
      }> = [];

      for (const preset of catalogPresets) {
        if (selectedServiceIds.includes(preset.id)) {
          payloads.push({
            containerId: selectedContainerId,
            serviceName: preset.name,
            providerType: preset.providerType,
            providerName: preset.providerName,
            quantity: 1,
            unitPriceUsd: preset.defaultPriceUsd,
          });
        }
      }

      if (customServiceName.trim().length >= 3) {
        payloads.push({
          containerId: selectedContainerId,
          serviceName: customServiceName.trim(),
          providerType: customProviderType,
          providerName: customProviderName.trim() || 'FNP Patio',
          quantity: 1,
          unitPriceUsd: Number(customPriceUsd) || 0,
        });
      }

      await Promise.all(
        payloads.map((body) =>
          apiClient.post<ServiceSheetContract>('/yard-services/sheets', body, {
            idempotencyKey: crypto.randomUUID(),
          }),
        ),
      );

      return payloads.length;
    },
    onSuccess: (count) => {
      setSelectedServiceIds([]);
      setCustomServiceName('');
      setCustomPriceUsd('0');
      setRegisterFeedback(
        count === 1
          ? '1 servicio registrado correctamente.'
          : `${count} servicios registrados correctamente.`,
      );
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

  const [uploadedSheetIds, setUploadedSheetIds] = useState<string[]>([]);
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
      void qc.invalidateQueries({ queryKey: ['yard-services'] });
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
      await apiClient.post(`/documents/expedientes/${container.expedienteId}/attachments`, {
        warehouseId: payload.sheet.warehouseId,
        documentKind: 'OTHER',
        fileName: safeFileName,
        contentBase64,
      });

      return payload.sheet.id;
    },
    onMutate: () => {
      setUploadFeedback(null);
    },
    onSuccess: (sheetId) => {
      setUploadedSheetIds((prev) => (prev.includes(sheetId) ? prev : [...prev, sheetId]));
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

  const page = sheetsQuery.data;
  const items = page?.items ?? [];
  const summary = page?.summary ?? cachedSummary;
  const containers = containersQuery.data?.items ?? [];
  const totalSheets = summary?.total ?? items.length;
  const signedSheets = summary?.signed ?? 0;
  const pendingSheets = summary?.pending ?? 0;
  const totalUsd = summary?.totalUsd ?? 0;
  const pageNumber = cursorStack.length + 1;
  const rangeStart = items.length === 0 ? 0 : cursorStack.length * PAGE_SIZE + 1;
  const rangeEnd = cursorStack.length * PAGE_SIZE + items.length;
  const canSubmitServices =
    Boolean(selectedContainerId) &&
    (selectedServiceIds.length > 0 || customServiceName.trim().length >= 3) &&
    !registerMutation.isPending;

  return (
    <div className="flex flex-col gap-2.5">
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
            <select
              id="yard-container-select"
              value={selectedContainerId}
              onChange={(e) => {
                setSelectedContainerId(e.target.value);
                setRegisterFeedback(null);
              }}
              className="h-9 w-full max-w-md rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1 focus:border-t1 focus:outline-none"
            >
              <option value="">
                {containersQuery.isLoading
                  ? 'Cargando contenedores...'
                  : containers.length === 0
                    ? 'No hay contenedores registrados todavía'
                    : 'Selecciona un contenedor...'}
              </option>
              {containers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.siglas} ({CONTAINER_STATUS_LABELS[c.status]})
                </option>
              ))}
            </select>
          </div>

          <div className="mb-3">
            <span className="mb-1.5 block text-[0.6875rem] font-medium text-t2">
              Servicios frecuentes (clic para marcar)
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {catalogPresets.map((svc) => {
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
                        ? 'border-t1 bg-act text-t1'
                        : 'border-hairline bg-canvas text-t2 hover:border-border-strong hover:bg-sub'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="block text-xs font-semibold leading-snug text-t1">
                        {svc.name}
                      </span>
                      <span className="mt-0.5 block text-[0.625rem] text-muted">
                        {svc.providerType === 'OWN' ? 'Propio' : 'Tercero'} ·{' '}
                        {formatMoney(svc.defaultPriceUsd, 'USD', { decimals: 0 })}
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
          </div>

          <div className="mb-3 grid grid-cols-1 gap-2 border-t border-hairline pt-3 sm:grid-cols-4">
            <input
              type="text"
              value={customServiceName}
              onChange={(e) => {
                setCustomServiceName(e.target.value);
              }}
              placeholder="Otro servicio (opcional)..."
              className="h-8.5 rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1 placeholder:text-t3 focus:border-t1 focus:outline-none sm:col-span-2"
            />
            <select
              aria-label="Tipo de proveedor"
              value={customProviderType}
              onChange={(e) => {
                const next = e.target.value as ServiceProviderType;
                setCustomProviderType(next);
                setCustomProviderName(next === 'OWN' ? 'FNP Patio' : 'Proveedor externo');
              }}
              className="h-8.5 rounded-ctrl border border-border-strong bg-canvas px-2 text-xs text-t1"
            >
              <option value="OWN">Propio</option>
              <option value="THIRD_PARTY">Tercero</option>
            </select>
            <input
              type="number"
              min="0"
              step="0.01"
              value={customPriceUsd}
              onChange={(e) => {
                setCustomPriceUsd(e.target.value);
              }}
              placeholder="Monto USD"
              className="h-8.5 rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1 placeholder:text-t3 focus:border-t1 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[0.6875rem] text-muted">
              {selectedServiceIds.length + (customServiceName.trim().length >= 3 ? 1 : 0)}{' '}
              servicio(s) seleccionado(s)
            </span>
            <button
              type="button"
              disabled={!canSubmitServices}
              onClick={() => {
                registerMutation.mutate();
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-ctrl bg-t1 px-4 text-xs font-semibold text-card transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{registerMutation.isPending ? 'Registrando...' : 'Registrar servicios'}</span>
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
      <section className="rounded-card border border-hairline bg-card p-4">
        {uploadFeedback && (
          <div
            role={uploadFeedback.kind === 'error' ? 'alert' : 'status'}
            className={`mb-3 flex items-center justify-between gap-2 rounded-ctrl border px-3 py-2 text-xs font-medium ${
              uploadFeedback.kind === 'error'
                ? 'border-red-300 bg-red-50 text-red-800'
                : 'border-emerald-300 bg-emerald-50 text-emerald-800'
            }`}
          >
            <span>{uploadFeedback.message}</span>
            <button
              type="button"
              onClick={() => {
                setUploadFeedback(null);
              }}
              className="text-[11px] font-semibold underline-offset-2 hover:underline"
            >
              Cerrar
            </button>
          </div>
        )}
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
                placeholder="Buscar hoja, siglas o servicio..."
                className="h-8 min-w-65 rounded-ctrl border border-border-strong bg-canvas pr-3 pl-8 text-xs text-t1 placeholder:text-t3 focus:border-t1 focus:outline-none"
              />
            </div>

            {(['ALL', 'OPEN', 'PARTIALLY_SIGNED', 'SIGNED'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setStatusFilter(status);
                  setCursorStack([]);
                }}
                className={`rounded-chip border px-3 py-1.5 text-[0.6875rem] font-semibold ${
                  statusFilter === status
                    ? 'border-t1 bg-act text-t1'
                    : 'border-border-strong bg-card text-t2 hover:bg-sub hover:text-t1'
                }`}
              >
                {status === 'ALL' ? 'Todas' : STATUS_LABELS[status]}
              </button>
            ))}

            <select
              aria-label="Ordenar hojas de servicios por fecha"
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCatalogOpen(true);
              }}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-3 text-xs font-semibold text-t1 hover:bg-sub"
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>Catálogo (RF-22)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSealingOpen(true);
              }}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-3 text-xs font-semibold text-t1 hover:bg-sub"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Actas de Precintaje</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowPicker((prev) => !prev);
              }}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-ctrl bg-t1 px-3 text-xs font-semibold text-card hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Registrar servicios</span>
            </button>
          </div>
        </div>

        {!isAuthenticated ? (
          <div className="rounded-ctrl bg-sub px-3 py-4 text-center text-xs text-t2">
            Inicia sesión para gestionar Hojas de Servicios.
          </div>
        ) : sheetsQuery.isLoading ? (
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
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-hairline text-left text-[0.625rem] font-semibold text-muted">
                  <th className="py-2.5 pr-3 pl-1">Hoja / Contenedor</th>
                  <th className="px-3 py-2.5">Servicio / Proveedor</th>
                  <th className="py-2.5 pr-8 pl-3 text-right">Monto USD</th>
                  <th className="px-3 py-2.5">Firmas (3/3)</th>
                  <th className="px-3 py-2.5">Estatus</th>
                  <th className="py-2.5 pr-1 pl-3 text-right">PDF</th>
                </tr>
              </thead>
              <tbody>
                {items.map((sheet) => (
                  <tr
                    key={sheet.id}
                    className="border-b border-hairline last:border-b-0 hover:bg-sub/40"
                  >
                    <td className="py-3 pr-3 pl-1">
                      <span className="block font-semibold text-t1">{sheet.sheetNumber}</span>
                      <span className="mt-0.5 block text-[0.625rem] text-muted">
                        {sheet.containerSiglas}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-t2">
                      <span className="block font-medium text-t1">{sheet.serviceName}</span>
                      <span className="mt-0.5 block text-[0.625rem] text-muted">
                        {sheet.providerType === 'OWN' ? 'Propio' : 'Tercero'} · {sheet.providerName}
                      </span>
                    </td>
                    <td className="py-3 pr-8 pl-3 text-right font-semibold tabular-nums text-t1">
                      {formatMoney(sheet.quantity * sheet.unitPriceUsd, 'USD')}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {SIGNATURE_META.map((sig) => {
                          const signed = Boolean(sheet[sig.field]);
                          return signed ? (
                            <span
                              key={sig.role}
                              className="inline-flex items-center gap-1 rounded-chip bg-act px-2 py-1 text-[0.625rem] font-semibold text-t1"
                            >
                              <CheckCircle2 className="h-3 w-3" />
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
                              className="inline-flex min-h-7 items-center rounded-ctrl border border-border-strong bg-card px-2 py-1 text-[0.625rem] font-semibold text-t2 hover:bg-sub hover:text-t1"
                            >
                              Firmar {sig.label}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span className="inline-flex items-center rounded-chip bg-sub px-2 py-1 text-[0.625rem] font-semibold text-t2">
                        {STATUS_LABELS[sheet.status]}
                      </span>
                    </td>
                    <td className="py-3 pr-1 pl-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            void openOfficialPdf('SERVICE_SHEET', sheet.sheetNumber);
                          }}
                          className="inline-flex min-h-7 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2 py-1 text-[0.625rem] font-semibold text-t1 hover:bg-sub"
                        >
                          <Printer className="h-3 w-3" />
                          <span>Imprimir</span>
                        </button>
                        <label
                          title={
                            uploadedSheetIds.includes(sheet.id)
                              ? 'Subir una nueva copia firmada para reemplazar la anterior'
                              : 'Subir copia firmada (PDF, JPG o PNG)'
                          }
                          className="inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2 py-1 text-[0.625rem] font-semibold text-t1 hover:bg-sub"
                        >
                          <Upload className="h-3 w-3" />
                          <span>
                            {uploadedSheetIds.includes(sheet.id) ? 'Reemplazar' : 'Subir firmada'}
                          </span>
                          <input
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg"
                            disabled={uploadSignedMutation.isPending}
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file) {
                                uploadSignedMutation.mutate({ sheet, file });
                              }
                            }}
                          />
                        </label>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {isAuthenticated && items.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-[0.6875rem] text-muted">
            <span className="tabular-nums">
              Mostrando <strong className="text-t1">{rangeStart}</strong>–
              <strong className="text-t1">{rangeEnd}</strong> de{' '}
              <strong className="text-t1">{formatInt(totalSheets)}</strong> · Página{' '}
              <strong className="text-t1">{pageNumber}</strong>
              {sheetsQuery.isFetching ? ' · Actualizando...' : ''}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={cursorStack.length === 0 || sheetsQuery.isFetching}
                onClick={() => {
                  setCursorStack((prev) => prev.slice(0, -1));
                }}
                className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 hover:bg-sub disabled:opacity-40"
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
                className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 hover:bg-sub disabled:opacity-40"
              >
                <span>Siguiente</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Modal Catálogo Operativo de Servicios (RF-22) */}
      {catalogOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-t1/45 p-4">
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col gap-3 rounded-card border border-t1 bg-card p-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-t1">
                  Catálogo Operativo de Servicios de Patio (RF-22)
                </h3>
                <p className="text-[0.6875rem] text-muted">
                  Crea, modifica o desactiva servicios diferenciando propios y terceros.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCatalogOpen(false);
                }}
                className="rounded-ctrl p-1 text-t2 hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 rounded-ctrl border border-hairline bg-canvas p-3 sm:grid-cols-6">
              <input
                value={newSvcCode}
                onChange={(e) => {
                  setNewSvcCode(e.target.value);
                }}
                placeholder="Código"
                className="h-8 rounded-ctrl border border-border-strong bg-card px-2 text-xs uppercase text-t1"
              />
              <input
                value={newSvcName}
                onChange={(e) => {
                  setNewSvcName(e.target.value);
                }}
                placeholder="Nombre del servicio"
                className="h-8 rounded-ctrl border border-border-strong bg-card px-2 text-xs text-t1 sm:col-span-2"
              />
              <select
                value={newSvcProviderType}
                onChange={(e) => {
                  const next = e.target.value as ServiceProviderType;
                  setNewSvcProviderType(next);
                  setNewSvcProviderName(next === 'OWN' ? 'FNP Patio' : 'Proveedor Externo');
                }}
                className="h-8 rounded-ctrl border border-border-strong bg-card px-2 text-xs text-t1"
              >
                <option value="OWN">Propio</option>
                <option value="THIRD_PARTY">Tercero</option>
              </select>
              <input
                type="number"
                min={0}
                step="0.01"
                value={newSvcPriceUsd}
                onChange={(e) => {
                  setNewSvcPriceUsd(e.target.value);
                }}
                placeholder="USD"
                className="h-8 rounded-ctrl border border-border-strong bg-card px-2 text-xs text-t1"
              />
              <button
                type="button"
                disabled={
                  createCatalogMutation.isPending ||
                  newSvcCode.trim().length < 2 ||
                  newSvcName.trim().length < 3
                }
                onClick={() => {
                  createCatalogMutation.mutate();
                }}
                className="h-8 rounded-ctrl border border-t1 bg-t1 px-3 text-xs font-semibold text-card disabled:opacity-50"
              >
                Crear
              </button>
            </div>

            <div className="flex-1 overflow-y-auto rounded-ctrl border border-hairline">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-hairline bg-sub/50 text-left text-[10px] text-muted">
                    <th className="px-3 py-2">Código</th>
                    <th className="px-3 py-2">Servicio</th>
                    <th className="px-3 py-2">Tipo</th>
                    <th className="px-3 py-2 text-right">Precio USD</th>
                    <th className="px-3 py-2 text-right">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {(catalogQuery.data ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-4 text-center text-muted">
                        Aún no hay servicios en el catálogo. Crea el primero arriba.
                      </td>
                    </tr>
                  ) : (
                    (catalogQuery.data ?? []).map((item) => (
                      <tr key={item.id} className="border-b border-hairline last:border-b-0">
                        <td className="px-3 py-2 font-mono text-[11px] font-semibold text-t1">
                          {item.code}
                        </td>
                        <td className="px-3 py-2 text-t1">
                          <span className="block font-medium">{item.name}</span>
                          <span className="text-[10px] text-muted">{item.defaultProviderName}</span>
                        </td>
                        <td className="px-3 py-2 text-t2">
                          {item.providerType === 'OWN' ? 'Propio' : 'Tercero'}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-t1">
                          {formatMoney(item.priceUsd, 'USD')}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            disabled={toggleCatalogMutation.isPending}
                            onClick={() => {
                              toggleCatalogMutation.mutate({
                                id: item.id,
                                isActive: !item.isActive,
                              });
                            }}
                            className="h-7 rounded-ctrl border border-border-strong bg-card px-2.5 text-[11px] font-semibold text-t2 hover:bg-sub"
                          >
                            {item.isActive ? 'Desactivar' : 'Activar'}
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

      {/* Modal Actas de Precintaje (RF-25) */}
      {sealingOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-t1/45 p-4">
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col gap-3 rounded-card border border-t1 bg-card p-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-t1">Actas de Precintaje (RF-25)</h3>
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
              <select
                value={sealContainerId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSealContainerId(id);
                  const found = containers.find((c) => c.id === id);
                  if (found) {
                    setPreviousSealCode(found.physicalSealCode ?? found.expectedSealCode);
                  }
                }}
                className="h-8 rounded-ctrl border border-border-strong bg-card px-2 text-xs text-t1"
              >
                <option value="">Selecciona contenedor...</option>
                {containers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.siglas} (Precinto actual: {c.physicalSealCode ?? c.expectedSealCode})
                  </option>
                ))}
              </select>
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
                  <tr className="border-b border-hairline bg-sub/50 text-left text-[10px] text-muted">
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
                              void openOfficialPdf('SEALING_ACT', act.id);
                            }}
                            className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-border-strong bg-card px-2 text-[11px] font-semibold text-t1 hover:bg-sub"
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
