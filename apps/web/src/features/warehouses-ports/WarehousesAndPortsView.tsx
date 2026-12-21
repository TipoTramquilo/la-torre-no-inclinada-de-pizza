import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Anchor, Building2, Pencil, Plus, Search, X } from 'lucide-react';
import type { PortContract, WarehouseContract } from '@almacen/contracts';
import { apiClient } from '@/shared/http/http-client';
import { getErrorMessage } from '@/shared/http/api-problem-error';
import { formatInt } from '@/shared/format/number';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { TableSkeleton } from '@/shared/ui/Skeleton';

export function WarehousesAndPortsView({ isAuthenticated }: { isAuthenticated: boolean }) {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<'warehouses' | 'ports'>('warehouses');
  const [search, setSearch] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  // Warehouse modal state
  const [whModalOpen, setWhModalOpen] = useState(false);
  const [editingWh, setEditingWh] = useState<WarehouseContract | null>(null);
  const [whCode, setWhCode] = useState('');
  const [whName, setWhName] = useState('');
  const [whActive, setWhActive] = useState(true);

  // Port modal state
  const [portModalOpen, setPortModalOpen] = useState(false);
  const [editingPort, setEditingPort] = useState<PortContract | null>(null);
  const [portCode, setPortCode] = useState('');
  const [portName, setPortName] = useState('');
  const [portCity, setPortCity] = useState('');
  const [portActive, setPortActive] = useState(true);

  const warehousesQuery = useQuery({
    queryKey: ['warehouses'],
    queryFn: ({ signal }) => apiClient.get<WarehouseContract[]>('/warehouses', signal),
    enabled: isAuthenticated,
    retry: false,
  });

  const portsQuery = useQuery({
    queryKey: ['ports'],
    queryFn: ({ signal }) => apiClient.get<PortContract[]>('/ports', signal),
    enabled: isAuthenticated,
    retry: false,
  });

  const saveWarehouseMutation = useMutation({
    mutationFn: async () => {
      if (editingWh) {
        return apiClient.patch<WarehouseContract>(`/warehouses/${editingWh.id}`, {
          code: whCode.trim().toUpperCase(),
          name: whName.trim(),
          isActive: whActive,
        });
      }
      return apiClient.post<WarehouseContract>('/warehouses', {
        code: whCode.trim().toUpperCase(),
        name: whName.trim(),
      });
    },
    onSuccess: () => {
      setActionError(null);
      setWhModalOpen(false);
      setEditingWh(null);
      void qc.invalidateQueries({ queryKey: ['warehouses'] });
    },
    onError: (err: unknown) => {
      setActionError(getErrorMessage(err, 'No fue posible guardar la sede.'));
    },
  });

  const savePortMutation = useMutation({
    mutationFn: async () => {
      if (editingPort) {
        return apiClient.patch<PortContract>(`/ports/${editingPort.id}`, {
          code: portCode.trim().toUpperCase(),
          name: portName.trim(),
          city: portCity.trim() || null,
          isActive: portActive,
        });
      }
      return apiClient.post<PortContract>('/ports', {
        code: portCode.trim().toUpperCase(),
        name: portName.trim(),
        city: portCity.trim() || null,
      });
    },
    onSuccess: () => {
      setActionError(null);
      setPortModalOpen(false);
      setEditingPort(null);
      void qc.invalidateQueries({ queryKey: ['ports'] });
    },
    onError: (err: unknown) => {
      setActionError(getErrorMessage(err, 'No fue posible guardar el puerto.'));
    },
  });

  const openCreateWh = () => {
    setActionError(null);
    setEditingWh(null);
    setWhCode('');
    setWhName('');
    setWhActive(true);
    setWhModalOpen(true);
  };

  const openEditWh = (wh: WarehouseContract) => {
    setActionError(null);
    setEditingWh(wh);
    setWhCode(wh.code);
    setWhName(wh.name);
    setWhActive(wh.isActive);
    setWhModalOpen(true);
  };

  const openCreatePort = () => {
    setActionError(null);
    setEditingPort(null);
    setPortCode('');
    setPortName('');
    setPortCity('');
    setPortActive(true);
    setPortModalOpen(true);
  };

  const openEditPort = (port: PortContract) => {
    setActionError(null);
    setEditingPort(port);
    setPortCode(port.code);
    setPortName(port.name);
    setPortCity(port.city ?? '');
    setPortActive(port.isActive);
    setPortModalOpen(true);
  };

  const warehouses = warehousesQuery.data ?? [];
  const ports = portsQuery.data ?? [];

  const q = search.trim().toLowerCase();
  const filteredWarehouses = warehouses.filter((wh) => {
    if (!q) return true;
    return wh.code.toLowerCase().includes(q) || wh.name.toLowerCase().includes(q);
  });
  const filteredPorts = ports.filter((port) => {
    if (!q) return true;
    return (
      port.code.toLowerCase().includes(q) ||
      port.name.toLowerCase().includes(q) ||
      (port.city ?? '').toLowerCase().includes(q)
    );
  });

  const activeQuery = activeTab === 'warehouses' ? warehousesQuery : portsQuery;

  return (
    <div className="flex flex-col gap-2.5">
      {/* Tabla principal de Sedes y Puertos */}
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
                placeholder={
                  activeTab === 'warehouses'
                    ? 'Buscar código o nombre de sede...'
                    : 'Buscar código, puerto o ciudad...'
                }
                className="h-8 w-full rounded-ctrl border border-border-strong bg-canvas pr-3 pl-8 text-xs text-t1 placeholder:text-t3 focus:border-t1 sm:min-w-56 2xl:min-w-64"
              />
            </div>

            <SegmentedControl
              ariaLabel="Cambiar entre sedes y puertos"
              value={activeTab}
              onChange={(val) => {
                setActiveTab(val);
                setSearch('');
              }}
              options={[
                {
                  value: 'warehouses',
                  label: 'Sedes / Almacenes',
                  badge: formatInt(warehouses.length),
                  icon: Building2,
                },
                {
                  value: 'ports',
                  label: 'Puertos',
                  badge: formatInt(ports.length),
                  icon: Anchor,
                },
              ]}
            />
          </div>

          <button
            type="button"
            disabled={!isAuthenticated}
            onClick={activeTab === 'warehouses' ? openCreateWh : openCreatePort}
            className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-t1 bg-t1 px-3 text-xs font-semibold text-card hover:opacity-90 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span>{activeTab === 'warehouses' ? 'Nueva Sede' : 'Nuevo Puerto'}</span>
          </button>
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
            Inicia sesión para gestionar las sedes y puertos del almacén.
          </div>
        ) : activeQuery.isLoading ? (
          <TableSkeleton rows={5} columns={activeTab === 'warehouses' ? 4 : 5} />
        ) : activeQuery.isError ? (
          <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-xs text-t1">
            {getErrorMessage(
              activeQuery.error,
              activeTab === 'warehouses'
                ? 'No se pudieron cargar las sedes.'
                : 'No se pudieron cargar los puertos.',
            )}
          </div>
        ) : activeTab === 'warehouses' ? (
          filteredWarehouses.length === 0 ? (
            <div className="rounded-ctrl bg-sub px-3 py-6 text-center text-xs text-t2">
              No hay sedes registradas que coincidan con el filtro actual.
            </div>
          ) : (
            <div className="-mx-5 overflow-x-auto">
              <table className="table-bleed w-full text-xs">
                <thead>
                  <tr className="text-left text-[0.625rem] font-semibold text-muted">
                    <th className="py-2.5 pr-2 pl-5 2xl:pr-3">Código</th>
                    <th className="px-2 py-2.5 2xl:px-3">Nombre de la Sede / Almacén</th>
                    <th className="px-2 py-2.5 2xl:px-3">Estatus</th>
                    <th className="py-2.5 pr-5 pl-2 text-right 2xl:pl-3">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredWarehouses.map((wh) => (
                    <tr key={wh.id} className="transition-colors hover:bg-sub/40">
                      <td className="py-3 pr-2 pl-5 font-semibold whitespace-nowrap tabular-nums text-t1 2xl:pr-3">
                        {wh.code}
                      </td>
                      <td className="px-2 py-3 font-medium text-t1 2xl:px-3">{wh.name}</td>
                      <td className="px-2 py-3 whitespace-nowrap 2xl:px-3">
                        <span
                          className={`inline-flex items-center rounded-chip px-2 py-0.5 text-[0.65625rem] font-semibold ${
                            wh.isActive
                              ? 'bg-channel-green/22 text-[#14532d] dark:bg-channel-green/14 dark:text-[#6ee7a0]'
                              : 'bg-channel-red/20 text-[#991b1b] dark:bg-channel-red/16 dark:text-[#fca5a5]'
                          }`}
                        >
                          {wh.isActive ? 'Activa' : 'Inactiva'}
                        </span>
                      </td>
                      <td className="py-3 pr-5 pl-2 text-right whitespace-nowrap 2xl:pl-3">
                        <button
                          type="button"
                          onClick={() => {
                            openEditWh(wh);
                          }}
                          className="inline-flex h-8 w-23 items-center justify-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 transition-colors hover:bg-sub"
                        >
                          <Pencil className="h-3.5 w-3.5 shrink-0" />
                          <span>Editar</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : filteredPorts.length === 0 ? (
          <div className="rounded-ctrl bg-sub px-3 py-6 text-center text-xs text-t2">
            No hay puertos registrados que coincidan con el filtro actual.
          </div>
        ) : (
          <div className="-mx-5 overflow-x-auto">
            <table className="table-bleed w-full text-xs">
              <thead>
                <tr className="text-left text-[0.625rem] font-semibold text-muted">
                  <th className="py-2.5 pr-2 pl-5 2xl:pr-3">Código</th>
                  <th className="px-2 py-2.5 2xl:px-3">Puerto</th>
                  <th className="px-2 py-2.5 2xl:px-3">Ciudad / Estado</th>
                  <th className="px-2 py-2.5 2xl:px-3">Estatus</th>
                  <th className="py-2.5 pr-5 pl-2 text-right 2xl:pl-3">Acción</th>
                </tr>
              </thead>
              <tbody>
                {filteredPorts.map((port) => (
                  <tr key={port.id} className="transition-colors hover:bg-sub/40">
                    <td className="py-3 pr-2 pl-5 font-semibold whitespace-nowrap tabular-nums text-t1 2xl:pr-3">
                      {port.code}
                    </td>
                    <td className="px-2 py-3 font-medium text-t1 2xl:px-3">{port.name}</td>
                    <td className="px-2 py-3 text-t2 2xl:px-3">
                      {port.city ?? <span className="text-t3">—</span>}
                    </td>
                    <td className="px-2 py-3 whitespace-nowrap 2xl:px-3">
                      <span
                        className={`inline-flex items-center rounded-chip px-2 py-0.5 text-[0.65625rem] font-semibold ${
                          port.isActive
                            ? 'bg-channel-green/22 text-[#14532d] dark:bg-channel-green/14 dark:text-[#6ee7a0]'
                            : 'bg-channel-red/20 text-[#991b1b] dark:bg-channel-red/16 dark:text-[#fca5a5]'
                        }`}
                      >
                        {port.isActive ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="py-3 pr-5 pl-2 text-right whitespace-nowrap 2xl:pl-3">
                      <button
                        type="button"
                        onClick={() => {
                          openEditPort(port);
                        }}
                        className="inline-flex h-8 w-23 items-center justify-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 transition-colors hover:bg-sub"
                      >
                        <Pencil className="h-3.5 w-3.5 shrink-0" />
                        <span>Editar</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal Sede / Almacén */}
      {whModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingWh ? 'Editar Sede' : 'Nueva Sede'}
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65"
        >
          <div className="flex w-full max-w-115 flex-col gap-3.5 rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-t1">
                {editingWh ? 'Editar Sede / Almacén' : 'Nueva Sede / Almacén'}
              </h3>
              <button
                type="button"
                aria-label="Cerrar modal"
                onClick={() => {
                  setWhModalOpen(false);
                }}
                className="rounded-ctrl p-1 text-t2 hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveWarehouseMutation.mutate();
              }}
              className="flex flex-col gap-3"
            >
              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">Código</label>
                <input
                  required
                  value={whCode}
                  onChange={(e) => {
                    setWhCode(e.target.value);
                  }}
                  placeholder="AGD-PC"
                  className="h-9.5 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
              </div>
              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">Nombre</label>
                <input
                  required
                  value={whName}
                  onChange={(e) => {
                    setWhName(e.target.value);
                  }}
                  placeholder="Almacén Puerto Cabello"
                  className="h-9.5 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
              </div>
              {editingWh && (
                <label className="flex cursor-pointer items-center gap-2 text-xs text-t1">
                  <input
                    type="checkbox"
                    checked={whActive}
                    onChange={(e) => {
                      setWhActive(e.target.checked);
                    }}
                    className="size-4 accent-t1"
                  />
                  <span>Sede activa</span>
                </label>
              )}
              <div className="mt-1 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setWhModalOpen(false);
                  }}
                  className="h-9 rounded-ctrl border border-border-strong bg-card px-3.5 text-xs font-semibold text-t1 hover:bg-sub"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saveWarehouseMutation.isPending}
                  className="h-9 rounded-ctrl border border-t1 bg-t1 px-4 text-xs font-semibold text-card hover:opacity-90 disabled:opacity-50"
                >
                  {saveWarehouseMutation.isPending ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Puerto */}
      {portModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingPort ? 'Editar Puerto' : 'Nuevo Puerto'}
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65"
        >
          <div className="flex w-full max-w-115 flex-col gap-3.5 rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-t1">
                {editingPort ? 'Editar Puerto' : 'Nuevo Puerto'}
              </h3>
              <button
                type="button"
                aria-label="Cerrar modal"
                onClick={() => {
                  setPortModalOpen(false);
                }}
                className="rounded-ctrl p-1 text-t2 hover:bg-sub hover:text-t1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                savePortMutation.mutate();
              }}
              className="flex flex-col gap-3"
            >
              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Código UN/LOCODE
                </label>
                <input
                  required
                  value={portCode}
                  onChange={(e) => {
                    setPortCode(e.target.value);
                  }}
                  placeholder="VEPBL"
                  className="h-9.5 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
              </div>
              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Nombre del Puerto
                </label>
                <input
                  required
                  value={portName}
                  onChange={(e) => {
                    setPortName(e.target.value);
                  }}
                  placeholder="Puerto Cabello"
                  className="h-9.5 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
              </div>
              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Ciudad / Estado
                </label>
                <input
                  value={portCity}
                  onChange={(e) => {
                    setPortCity(e.target.value);
                  }}
                  placeholder="Carabobo"
                  className="h-9.5 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
              </div>
              {editingPort && (
                <label className="flex cursor-pointer items-center gap-2 text-xs text-t1">
                  <input
                    type="checkbox"
                    checked={portActive}
                    onChange={(e) => {
                      setPortActive(e.target.checked);
                    }}
                    className="size-4 accent-t1"
                  />
                  <span>Puerto activo</span>
                </label>
              )}
              <div className="mt-1 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPortModalOpen(false);
                  }}
                  className="h-9 rounded-ctrl border border-border-strong bg-card px-3.5 text-xs font-semibold text-t1 hover:bg-sub"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savePortMutation.isPending}
                  className="h-9 rounded-ctrl border border-t1 bg-t1 px-4 text-xs font-semibold text-card hover:opacity-90 disabled:opacity-50"
                >
                  {savePortMutation.isPending ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
