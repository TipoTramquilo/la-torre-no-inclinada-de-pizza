import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Anchor, Building2, Pencil, Plus, X } from 'lucide-react';
import type { PortContract, WarehouseContract } from '@almacen/contracts';
import { apiClient } from '@/shared/http/http-client';
import { getErrorMessage } from '@/shared/http/api-problem-error';

export function WarehousesAndPortsView({ isAuthenticated }: { isAuthenticated: boolean }) {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<'warehouses' | 'ports'>('warehouses');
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
  });

  const portsQuery = useQuery({
    queryKey: ['ports'],
    queryFn: ({ signal }) => apiClient.get<PortContract[]>('/ports', signal),
    enabled: isAuthenticated,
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

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-card border border-border-subtle bg-card p-5 shadow-card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-ctrl border border-border-strong bg-canvas p-0.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab('warehouses');
              }}
              className={`inline-flex h-8 items-center gap-1.5 rounded-[5px] px-3 text-xs font-semibold transition-colors ${
                activeTab === 'warehouses'
                  ? 'bg-t1 text-card'
                  : 'text-t2 hover:bg-sub/60 hover:text-t1'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>Sedes / Almacenes ({warehouses.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('ports');
              }}
              className={`inline-flex h-8 items-center gap-1.5 rounded-[5px] px-3 text-xs font-semibold transition-colors ${
                activeTab === 'ports' ? 'bg-t1 text-card' : 'text-t2 hover:bg-sub/60 hover:text-t1'
              }`}
            >
              <Anchor className="h-3.5 w-3.5" />
              <span>Puertos ({ports.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={activeTab === 'warehouses' ? openCreateWh : openCreatePort}
            className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-t1 bg-t1 px-3 text-xs font-semibold text-card hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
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
              className="rounded-ctrl border border-red-400/60 bg-card px-2 py-0.5 text-[0.6875rem] font-semibold text-t1"
            >
              Cerrar
            </button>
          </div>
        )}

        {activeTab === 'warehouses' ? (
          <div className="table-bleed overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-hairline text-[0.6875rem] font-semibold tracking-wider text-muted uppercase">
                  <th className="py-2.5 pr-3 pl-5">Código</th>
                  <th className="px-3 py-2.5">Nombre de la Sede / Almacén</th>
                  <th className="px-3 py-2.5">Estado</th>
                  <th className="py-2.5 pr-5 pl-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {warehouses.map((wh) => (
                  <tr key={wh.id} className="hover:bg-sub/40">
                    <td className="py-3 pr-3 pl-5 font-mono font-semibold text-t1">{wh.code}</td>
                    <td className="px-3 py-3 text-t1">{wh.name}</td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex items-center rounded-chip px-2 py-0.5 text-[0.65625rem] font-semibold ${
                          wh.isActive
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-sub text-t3'
                        }`}
                      >
                        {wh.isActive ? 'Activa' : 'Inactiva'}
                      </span>
                    </td>
                    <td className="py-3 pr-5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          openEditWh(wh);
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 hover:bg-sub"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Editar</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="table-bleed overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-hairline text-[0.6875rem] font-semibold tracking-wider text-muted uppercase">
                  <th className="py-2.5 pr-3 pl-5">Código</th>
                  <th className="px-3 py-2.5">Puerto</th>
                  <th className="px-3 py-2.5">Ciudad / Estado</th>
                  <th className="px-3 py-2.5">Estado</th>
                  <th className="py-2.5 pr-5 pl-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {ports.map((port) => (
                  <tr key={port.id} className="hover:bg-sub/40">
                    <td className="py-3 pr-3 pl-5 font-mono font-semibold text-t1">{port.code}</td>
                    <td className="px-3 py-3 text-t1">{port.name}</td>
                    <td className="px-3 py-3 text-t2">{port.city ?? '—'}</td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex items-center rounded-chip px-2 py-0.5 text-[0.65625rem] font-semibold ${
                          port.isActive
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-sub text-t3'
                        }`}
                      >
                        {port.isActive ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="py-3 pr-5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          openEditPort(port);
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 hover:bg-sub"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Editar</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Sede / Almacén */}
      {whModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingWh ? 'Editar Sede' : 'Nueva Sede'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-card border border-border-subtle bg-card p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-t1">
                {editingWh ? 'Editar Sede / Almacén' : 'Nueva Sede / Almacén'}
              </h3>
              <button
                type="button"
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
                <label className="mb-1 block text-xs font-medium text-t2">Código</label>
                <input
                  required
                  value={whCode}
                  onChange={(e) => {
                    setWhCode(e.target.value);
                  }}
                  placeholder="AGD-PC"
                  className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-t2">Nombre</label>
                <input
                  required
                  value={whName}
                  onChange={(e) => {
                    setWhName(e.target.value);
                  }}
                  placeholder="Almacén Puerto Cabello"
                  className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
              </div>
              {editingWh && (
                <label className="flex items-center gap-2 text-xs text-t1">
                  <input
                    type="checkbox"
                    checked={whActive}
                    onChange={(e) => {
                      setWhActive(e.target.checked);
                    }}
                  />
                  <span>Sede activa</span>
                </label>
              )}
              <div className="mt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setWhModalOpen(false);
                  }}
                  className="h-8 rounded-ctrl border border-border-strong bg-card px-3 text-xs font-semibold text-t1 hover:bg-sub"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saveWarehouseMutation.isPending}
                  className="h-8 rounded-ctrl border border-t1 bg-t1 px-3 text-xs font-semibold text-card hover:opacity-90 disabled:opacity-50"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-card border border-border-subtle bg-card p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-t1">
                {editingPort ? 'Editar Puerto' : 'Nuevo Puerto'}
              </h3>
              <button
                type="button"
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
                <label className="mb-1 block text-xs font-medium text-t2">Código UN/LOCODE</label>
                <input
                  required
                  value={portCode}
                  onChange={(e) => {
                    setPortCode(e.target.value);
                  }}
                  placeholder="VEPBL"
                  className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-t2">Nombre del Puerto</label>
                <input
                  required
                  value={portName}
                  onChange={(e) => {
                    setPortName(e.target.value);
                  }}
                  placeholder="Puerto Cabello"
                  className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-t2">Ciudad / Estado</label>
                <input
                  value={portCity}
                  onChange={(e) => {
                    setPortCity(e.target.value);
                  }}
                  placeholder="Carabobo"
                  className="h-9 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
              </div>
              {editingPort && (
                <label className="flex items-center gap-2 text-xs text-t1">
                  <input
                    type="checkbox"
                    checked={portActive}
                    onChange={(e) => {
                      setPortActive(e.target.checked);
                    }}
                  />
                  <span>Puerto activo</span>
                </label>
              )}
              <div className="mt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPortModalOpen(false);
                  }}
                  className="h-8 rounded-ctrl border border-border-strong bg-card px-3 text-xs font-semibold text-t1 hover:bg-sub"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savePortMutation.isPending}
                  className="h-8 rounded-ctrl border border-t1 bg-t1 px-3 text-xs font-semibold text-card hover:opacity-90 disabled:opacity-50"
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
