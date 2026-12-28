import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Briefcase,
  Building2,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import {
  SERVICE_PROVIDER_TYPES,
  type ServiceProviderType,
  type WarehouseContract,
  type YardServiceCatalogItemContract,
} from '@almacen/contracts';
import { apiClient } from '@/shared/http/http-client';
import { ApiProblemError } from '@/shared/http/api-problem-error';
import { formatInt, formatMoney } from '@/shared/format/number';
import { KpiStrip } from '@/shared/ui/KpiStrip';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { Select } from '@/shared/ui/Select';
import { TableSkeleton } from '@/shared/ui/Skeleton';

const catalogFormSchema = z.object({
  warehouseId: z.string().min(1, 'Debes seleccionar una sede operativa.'),
  code: z
    .string()
    .trim()
    .min(2, 'El código debe tener al menos 2 caracteres.')
    .max(40, 'El código no puede superar 40 caracteres.'),
  name: z
    .string()
    .trim()
    .min(3, 'El nombre del servicio debe tener al menos 3 caracteres.')
    .max(160, 'El nombre no puede superar 160 caracteres.'),
  providerType: z.enum(SERVICE_PROVIDER_TYPES),
  defaultProviderName: z
    .string()
    .trim()
    .min(2, 'El nombre del proveedor es obligatorio.')
    .max(140, 'El proveedor no puede superar 140 caracteres.'),
  priceUsd: z
    .string()
    .trim()
    .refine((val) => val !== '' && Number.isFinite(Number(val)) && Number(val) >= 0, {
      message: 'Ingresa un monto USD válido mayor o igual a 0.',
    }),
  isActive: z.boolean(),
});

type CatalogFormValues = z.infer<typeof catalogFormSchema>;

export function PrivateServicesCatalogView({
  isAuthenticated,
  warehouses,
  defaultWarehouseId,
}: {
  isAuthenticated: boolean;
  warehouses: WarehouseContract[];
  defaultWarehouseId: string;
}) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [providerFilter, setProviderFilter] = useState<ServiceProviderType | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<YardServiceCatalogItemContract | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const resolvedDefaultWarehouseId = defaultWarehouseId || (warehouses[0]?.id ?? '');

  const catalogQuery = useQuery({
    queryKey: ['yard-services', 'catalog', 'admin', defaultWarehouseId || 'all'],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      params.set('includeInactive', 'true');
      if (defaultWarehouseId) params.set('warehouseId', defaultWarehouseId);
      return apiClient.get<YardServiceCatalogItemContract[]>(
        `/yard-services/catalog?${params.toString()}`,
        signal,
      );
    },
    enabled: isAuthenticated,
    retry: false,
  });

  const form = useForm<CatalogFormValues>({
    resolver: zodResolver(catalogFormSchema),
    defaultValues: {
      warehouseId: resolvedDefaultWarehouseId,
      code: '',
      name: '',
      providerType: 'OWN',
      defaultProviderName: 'FNP Patio',
      priceUsd: '0',
      isActive: true,
    },
  });

  useEffect(() => {
    if (!modalOpen) return;
    if (editingItem) {
      form.reset({
        warehouseId: editingItem.warehouseId,
        code: editingItem.code,
        name: editingItem.name,
        providerType: editingItem.providerType,
        defaultProviderName: editingItem.defaultProviderName,
        priceUsd: String(editingItem.priceUsd),
        isActive: editingItem.isActive,
      });
    } else {
      form.reset({
        warehouseId: resolvedDefaultWarehouseId,
        code: '',
        name: '',
        providerType: 'OWN',
        defaultProviderName: 'FNP Patio',
        priceUsd: '0',
        isActive: true,
      });
    }
  }, [modalOpen, editingItem, resolvedDefaultWarehouseId, form]);

  const saveMutation = useMutation({
    mutationFn: (values: CatalogFormValues) => {
      const priceUsd = Number(values.priceUsd);
      if (editingItem) {
        return apiClient.request<YardServiceCatalogItemContract>(
          `/yard-services/catalog/${editingItem.id}`,
          {
            method: 'PATCH',
            body: {
              code: values.code.trim().toUpperCase(),
              name: values.name.trim(),
              providerType: values.providerType,
              defaultProviderName: values.defaultProviderName.trim(),
              priceUsd,
              isActive: values.isActive,
            },
          },
        );
      }

      return apiClient.post<YardServiceCatalogItemContract>('/yard-services/catalog', {
        warehouseId: values.warehouseId,
        code: values.code.trim().toUpperCase(),
        name: values.name.trim(),
        providerType: values.providerType,
        defaultProviderName: values.defaultProviderName.trim(),
        priceUsd,
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['yard-services', 'catalog'] });
      setModalOpen(false);
      setEditingItem(null);
      setActionError(null);
    },
    onError: (err) => {
      if (err instanceof ApiProblemError && err.status === 422) {
        for (const param of err.invalidParams) {
          if (param.name in catalogFormSchema.shape) {
            form.setError(param.name as keyof CatalogFormValues, { message: param.reason });
          }
        }
      }
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (payload: { item: YardServiceCatalogItemContract; isActive: boolean }) =>
      apiClient.request<YardServiceCatalogItemContract>(
        `/yard-services/catalog/${payload.item.id}`,
        {
          method: 'PATCH',
          body: { isActive: payload.isActive },
        },
      ),
    onSuccess: () => {
      setActionError(null);
      void qc.invalidateQueries({ queryKey: ['yard-services', 'catalog'] });
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiProblemError
          ? err.detail
          : 'No se pudo actualizar el estado del servicio.',
      );
    },
  });

  const deleteCatalogMutation = useMutation({
    mutationFn: (id: string) =>
      apiClient.request<void>(`/yard-services/catalog/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      setActionError(null);
      void qc.invalidateQueries({ queryKey: ['yard-services', 'catalog'] });
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiProblemError ? err.detail : 'No se pudo eliminar el servicio.',
      );
    },
  });

  const allItems = catalogQuery.data ?? [];
  const warehouseById = new Map(warehouses.map((w) => [w.id, `${w.code} · ${w.name}`]));

  const q = search.trim().toLowerCase();
  const filteredItems = allItems.filter((item) => {
    if (providerFilter !== 'ALL' && item.providerType !== providerFilter) return false;
    if (statusFilter === 'ACTIVE' && !item.isActive) return false;
    if (statusFilter === 'INACTIVE' && item.isActive) return false;
    if (!q) return true;
    return (
      item.code.toLowerCase().includes(q) ||
      item.name.toLowerCase().includes(q) ||
      item.defaultProviderName.toLowerCase().includes(q)
    );
  });

  const activeCount = allItems.filter((i) => i.isActive).length;
  const ownCount = allItems.filter((i) => i.providerType === 'OWN').length;
  const thirdPartyCount = allItems.filter((i) => i.providerType === 'THIRD_PARTY').length;

  const openCreateModal = () => {
    setActionError(null);
    saveMutation.reset();
    setEditingItem(null);
    setModalOpen(true);
  };

  const openEditModal = (item: YardServiceCatalogItemContract) => {
    setActionError(null);
    saveMutation.reset();
    setEditingItem(item);
    setModalOpen(true);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* KPI Strip */}
      <KpiStrip
        items={[
          {
            id: 'total-services',
            label: 'Total Servicios',
            icon: Settings2,
            value: formatInt(allItems.length),
            caption: 'Catálogo en base de datos',
            loading: catalogQuery.isLoading,
          },
          {
            id: 'active-services',
            label: 'Servicios Activos',
            icon: CheckCircle2,
            value: formatInt(activeCount),
            caption: 'Disponibles en registro de patio',
            loading: catalogQuery.isLoading,
          },
          {
            id: 'own-services',
            label: 'Servicios Propios',
            icon: Briefcase,
            value: formatInt(ownCount),
            caption: 'Ejecutados por FNP Patio',
            loading: catalogQuery.isLoading,
          },
          {
            id: 'third-party-services',
            label: 'Servicios de Terceros',
            icon: Building2,
            value: formatInt(thirdPartyCount),
            caption: 'Proveedores externos',
            loading: catalogQuery.isLoading,
          },
        ]}
      />

      {/* Tabla principal de administración del catálogo */}
      <section className="surface-card rounded-card border border-hairline bg-card px-5 py-4">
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
                placeholder="Buscar código, nombre o proveedor..."
                className="h-8 w-full rounded-ctrl border border-border-strong bg-canvas pr-3 pl-8 text-xs text-t1 placeholder:text-t3 focus:border-t1 sm:min-w-64"
              />
            </div>

            <SegmentedControl
              ariaLabel="Filtrar servicios por tipo de proveedor"
              value={providerFilter}
              onChange={(val) => {
                setProviderFilter(val);
              }}
              options={[
                { value: 'ALL', label: 'Todos' },
                { value: 'OWN', label: 'Propios' },
                { value: 'THIRD_PARTY', label: 'Terceros' },
              ]}
            />

            <Select
              aria-label="Filtrar por estado del servicio"
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val as 'ALL' | 'ACTIVE' | 'INACTIVE');
              }}
              options={[
                { value: 'ALL', label: 'Todos los estados' },
                { value: 'ACTIVE', label: 'Solo activos' },
                { value: 'INACTIVE', label: 'Solo inactivos' },
              ]}
              className="h-8 rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs font-medium text-t1 hover:bg-sub/60"
            />
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-t1 bg-t1 px-3 text-xs font-semibold text-card hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Nuevo servicio</span>
          </button>
        </div>

        {!isAuthenticated ? (
          <div className="rounded-ctrl bg-sub px-3 py-4 text-center text-xs text-t2">
            Inicia sesión para administrar el catálogo de servicios.
          </div>
        ) : catalogQuery.isLoading ? (
          <TableSkeleton rows={6} columns={7} />
        ) : catalogQuery.isError ? (
          <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-xs text-t1">
            {catalogQuery.error instanceof ApiProblemError
              ? catalogQuery.error.detail
              : 'No se pudo cargar el catálogo de servicios.'}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-ctrl bg-sub px-3 py-6 text-center text-xs text-t2">
            No se encontraron servicios con los filtros seleccionados.
          </div>
        ) : (
          <div className="-mx-5 overflow-x-auto">
            <table className="table-bleed w-full text-xs">
              <thead>
                <tr className="text-left text-[0.625rem] font-semibold text-muted">
                  <th className="py-2.5 pr-3 pl-5">Código</th>
                  <th className="px-3 py-2.5">Servicio / Proveedor</th>
                  <th className="px-3 py-2.5">Sede</th>
                  <th className="px-3 py-2.5">Tipo</th>
                  <th className="py-2.5 pr-8 pl-3 text-right">Precio USD</th>
                  <th className="px-3 py-2.5">Estado</th>
                  <th className="py-2.5 pr-5 pl-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-sub/40">
                    <td className="py-3 pr-3 pl-5 whitespace-nowrap font-semibold tabular-nums text-t1">
                      {item.code}
                    </td>
                    <td className="px-3 py-3">
                      <span className="block font-semibold text-t1">{item.name}</span>
                      <span className="mt-0.5 block text-[0.65625rem] text-muted">
                        {item.defaultProviderName}
                      </span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-[0.6875rem] text-t2">
                      {warehouseById.get(item.warehouseId) ?? item.warehouseId.slice(0, 8)}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-t2">
                      <span className="inline-flex items-center rounded-chip bg-sub px-2 py-0.5 text-[0.65625rem] font-semibold text-t2">
                        {item.providerType === 'OWN' ? 'Propio' : 'Tercero'}
                      </span>
                    </td>
                    <td className="py-3 pr-8 pl-3 text-right whitespace-nowrap font-semibold tabular-nums text-t1">
                      {formatMoney(item.priceUsd, 'USD')}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-chip px-2 py-0.5 text-[0.65625rem] font-semibold ${
                          item.isActive
                            ? 'bg-channel-green/22 text-[#14532d] dark:bg-channel-green/14 dark:text-[#6ee7a0]'
                            : 'bg-channel-red/20 text-[#991b1b] dark:bg-channel-red/16 dark:text-[#fca5a5]'
                        }`}
                      >
                        {item.isActive ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="py-3 pr-5 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            openEditModal(item);
                          }}
                          className="inline-flex h-8 w-23 items-center justify-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 transition-colors hover:bg-sub"
                        >
                          <Pencil className="h-3.5 w-3.5 shrink-0" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          disabled={toggleActiveMutation.isPending}
                          onClick={() => {
                            toggleActiveMutation.mutate({ item, isActive: !item.isActive });
                          }}
                          className="inline-flex h-8 w-23 items-center justify-center rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t2 transition-colors hover:bg-sub hover:text-t1 disabled:opacity-50"
                        >
                          {item.isActive ? 'Desactivar' : 'Activar'}
                        </button>
                        <button
                          type="button"
                          disabled={deleteCatalogMutation.isPending}
                          onClick={() => {
                            if (
                              window.confirm(
                                `¿Eliminar el servicio "${item.name}" (${item.code})? No volverá a mostrarse en el catálogo.`,
                              )
                            ) {
                              deleteCatalogMutation.mutate(item.id);
                            }
                          }}
                          title="Eliminar servicio"
                          aria-label={`Eliminar servicio ${item.code}`}
                          className="inline-flex size-8 items-center justify-center rounded-ctrl border border-border-strong bg-card text-t2 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:opacity-50 dark:hover:border-red-900/50 dark:hover:bg-red-950/30 dark:hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5 shrink-0" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal Crear / Editar Servicio Privado */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingItem ? 'Modificar servicio' : 'Nuevo servicio'}
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65"
        >
          <div className="w-full max-w-lg rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-t1">
                  {editingItem ? 'Modificar servicio' : 'Nuevo servicio'}
                </h2>
                <p className="text-[0.6875rem] text-muted">
                  {editingItem
                    ? 'Actualiza los datos del servicio en el catálogo operativo.'
                    : 'Agrega un nuevo servicio disponible para las Hojas de Servicios.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingItem(null);
                }}
                aria-label="Cerrar modal"
                className="rounded-ctrl p-1 text-t2 hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                void form.handleSubmit((values) => {
                  saveMutation.mutate(values);
                })(e);
              }}
              className="flex flex-col gap-3"
            >
              {!editingItem && (
                <div>
                  <label
                    htmlFor="svc-warehouse"
                    className="mb-1 block text-[0.6875rem] font-medium text-t2"
                  >
                    Sede operativa
                  </label>
                  <Controller
                    control={form.control}
                    name="warehouseId"
                    render={({ field }) => (
                      <Select
                        id="svc-warehouse"
                        aria-label="Sede operativa"
                        value={field.value}
                        onChange={field.onChange}
                        placeholder="Selecciona una sede..."
                        options={warehouses.map((wh) => ({
                          value: wh.id,
                          label: `${wh.code} · ${wh.name}`,
                        }))}
                        className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                      />
                    )}
                  />
                  {form.formState.errors.warehouseId && (
                    <p className="mt-1 text-[0.6875rem] text-red-700 dark:text-red-400">
                      {form.formState.errors.warehouseId.message}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="svc-code"
                    className="mb-1 block text-[0.6875rem] font-medium text-t2"
                  >
                    Código
                  </label>
                  <input
                    id="svc-code"
                    type="text"
                    placeholder="SRV-POS"
                    {...form.register('code')}
                    className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 font-mono text-xs uppercase text-t1 focus:border-t1"
                  />
                  {form.formState.errors.code && (
                    <p className="mt-1 text-[0.6875rem] text-red-700 dark:text-red-400">
                      {form.formState.errors.code.message}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="svc-name"
                    className="mb-1 block text-[0.6875rem] font-medium text-t2"
                  >
                    Nombre del servicio
                  </label>
                  <input
                    id="svc-name"
                    type="text"
                    placeholder="Ej. Posicionamiento para reconocimiento"
                    {...form.register('name')}
                    className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1 focus:border-t1"
                  />
                  {form.formState.errors.name && (
                    <p className="mt-1 text-[0.6875rem] text-red-700 dark:text-red-400">
                      {form.formState.errors.name.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="svc-provider-type"
                    className="mb-1 block text-[0.6875rem] font-medium text-t2"
                  >
                    Tipo de proveedor
                  </label>
                  <Controller
                    control={form.control}
                    name="providerType"
                    render={({ field }) => (
                      <Select
                        id="svc-provider-type"
                        aria-label="Tipo de proveedor"
                        value={field.value}
                        onChange={(val) => {
                          const next = val as ServiceProviderType;
                          field.onChange(next);
                          const currentName = form.getValues('defaultProviderName').trim();
                          if (
                            !editingItem &&
                            (currentName === '' ||
                              currentName === 'FNP Patio' ||
                              currentName === 'Proveedor externo')
                          ) {
                            form.setValue(
                              'defaultProviderName',
                              next === 'OWN' ? 'FNP Patio' : 'Proveedor externo',
                            );
                          }
                        }}
                        options={[
                          { value: 'OWN', label: 'Propio' },
                          { value: 'THIRD_PARTY', label: 'Tercero' },
                        ]}
                        className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                      />
                    )}
                  />
                </div>

                <div>
                  <label
                    htmlFor="svc-provider-name"
                    className="mb-1 block text-[0.6875rem] font-medium text-t2"
                  >
                    Proveedor por defecto
                  </label>
                  <input
                    id="svc-provider-name"
                    type="text"
                    placeholder="FNP Patio"
                    {...form.register('defaultProviderName')}
                    className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1 focus:border-t1"
                  />
                  {form.formState.errors.defaultProviderName && (
                    <p className="mt-1 text-[0.6875rem] text-red-700 dark:text-red-400">
                      {form.formState.errors.defaultProviderName.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="svc-price-usd"
                    className="mb-1 block text-[0.6875rem] font-medium text-t2"
                  >
                    Precio USD
                  </label>
                  <input
                    id="svc-price-usd"
                    type="number"
                    min="0"
                    step="0.01"
                    {...form.register('priceUsd')}
                    className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs tabular-nums text-t1 focus:border-t1"
                  />
                  {form.formState.errors.priceUsd && (
                    <p className="mt-1 text-[0.6875rem] text-red-700 dark:text-red-400">
                      {form.formState.errors.priceUsd.message}
                    </p>
                  )}
                </div>
              </div>

              {editingItem && (
                <label className="flex items-center gap-2 text-xs text-t1">
                  <input
                    type="checkbox"
                    {...form.register('isActive')}
                    className="size-4 rounded border-border-strong accent-t1"
                  />
                  <span>Servicio activo (visible en el formulario de registro)</span>
                </label>
              )}

              {saveMutation.isError && (
                <p
                  role="alert"
                  className="rounded-ctrl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
                >
                  {saveMutation.error instanceof ApiProblemError
                    ? saveMutation.error.detail
                    : 'No se pudo guardar el servicio.'}
                </p>
              )}

              <div className="mt-1 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setEditingItem(null);
                  }}
                  className="h-9 rounded-ctrl border border-border-strong bg-card px-3.5 text-xs font-semibold text-t2 hover:bg-sub hover:text-t1"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="h-9 rounded-ctrl bg-t1 px-4 text-xs font-semibold text-card hover:opacity-90 disabled:opacity-50"
                >
                  {saveMutation.isPending
                    ? 'Guardando...'
                    : editingItem
                      ? 'Guardar cambios'
                      : 'Crear servicio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
