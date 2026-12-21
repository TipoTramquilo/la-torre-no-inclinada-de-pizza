import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Search, X } from 'lucide-react';
import {
  USER_ROLES,
  type AuthUserContract,
  type UserRole,
  type WarehouseContract,
} from '@almacen/contracts';
import { apiClient } from '@/shared/http/http-client';
import { TableSkeleton } from '@/shared/ui/Skeleton';
import { ApiProblemError } from '@/shared/http/api-problem-error';
import { formatInt } from '@/shared/format/number';

const ROLE_LABELS: Record<UserRole, string> = {
  CUSTOMS_AGENT: 'Agente Aduanal',
  YARD_STAFF: 'Personal de Patio',
  OPERATIONS: 'Operaciones',
  ADMINISTRATION: 'Administración',
  MANAGEMENT: 'Gerencia',
  EXECUTIVE: 'Directiva',
};

const createUserSchema = z.object({
  fullName: z.string().trim().min(2, 'El nombre completo es obligatorio.').max(120),
  email: z.email('Correo electrónico inválido.'),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.').max(128),
  role: z.enum(USER_ROLES),
  warehouseId: z.string(),
});

type CreateUserFormValues = z.infer<typeof createUserSchema>;

export function UsersView({ isAuthenticated }: { isAuthenticated: boolean }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | 'ALL'>('ALL');
  const [modalOpen, setModalOpen] = useState(false);

  const usersQuery = useQuery({
    queryKey: ['auth', 'users'],
    queryFn: ({ signal }) => apiClient.get<AuthUserContract[]>('/auth/users', signal),
    enabled: isAuthenticated,
    retry: false,
  });

  const warehousesQuery = useQuery({
    queryKey: ['warehouses'],
    queryFn: ({ signal }) => apiClient.get<WarehouseContract[]>('/warehouses', signal),
    enabled: isAuthenticated,
    retry: false,
  });

  const form = useForm<CreateUserFormValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      role: 'OPERATIONS',
      warehouseId: '',
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateUserFormValues) =>
      apiClient.post<AuthUserContract>('/auth/users', {
        email: values.email.trim(),
        fullName: values.fullName.trim(),
        password: values.password,
        role: values.role,
        warehouseId: values.warehouseId.trim().length > 0 ? values.warehouseId : null,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['auth', 'users'] });
      form.reset();
      setModalOpen(false);
    },
    onError: (err) => {
      if (err instanceof ApiProblemError && err.status === 422) {
        for (const param of err.invalidParams) {
          if (param.name in createUserSchema.shape) {
            form.setError(param.name as keyof CreateUserFormValues, { message: param.reason });
          }
        }
      }
    },
  });

  const allUsers = usersQuery.data ?? [];
  const warehouses = warehousesQuery.data ?? [];
  const warehouseById = new Map(warehouses.map((w) => [w.id, `${w.code} · ${w.name}`]));

  const q = search.trim().toLowerCase();
  const filteredUsers = allUsers.filter((u) => {
    if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
    if (!q) return true;
    return u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
  });

  const internalCount = allUsers.filter((u) => u.role !== 'CUSTOMS_AGENT').length;
  const agentsCount = allUsers.filter((u) => u.role === 'CUSTOMS_AGENT').length;
  const activeCount = allUsers.filter((u) => u.isActive).length;

  return (
    <div className="flex flex-col gap-2.5">
      {/* KPI Strip */}
      <section className="grid grid-cols-1 rounded-card border border-hairline bg-card sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex min-h-26 flex-col justify-between p-4">
          <span className="text-[11px] text-muted">Total Usuarios</span>
          <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
            {formatInt(allUsers.length)}
          </strong>
          <span className="text-[10.5px] text-t3">Cuentas registradas</span>
        </div>
        <div className="flex min-h-26 flex-col justify-between border-t border-hairline p-4 sm:border-t-0 sm:border-l">
          <span className="text-[11px] text-muted">Personal Interno</span>
          <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
            {formatInt(internalCount)}
          </strong>
          <span className="text-[10.5px] text-t3">Empresa y operación</span>
        </div>
        <div className="flex min-h-26 flex-col justify-between border-t border-hairline p-4 lg:border-t-0 lg:border-l">
          <span className="text-[11px] text-muted">Agentes Aduanales</span>
          <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
            {formatInt(agentsCount)}
          </strong>
          <span className="text-[10.5px] text-t3">Portal externo</span>
        </div>
        <div className="flex min-h-26 flex-col justify-between border-t border-hairline p-4 sm:border-l lg:border-t-0">
          <span className="text-[11px] text-muted">Activos</span>
          <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
            {formatInt(activeCount)}
          </strong>
          <span className="text-[10.5px] text-t3">Con acceso habilitado</span>
        </div>
      </section>

      {/* Tabla de Usuarios */}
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
                placeholder="Buscar nombre o correo..."
                className="h-8 min-w-60 rounded-ctrl border border-border-strong bg-canvas pr-3 pl-8 text-xs text-t1 placeholder:text-t3 focus:border-t1 focus:outline-none"
              />
            </div>

            <select
              aria-label="Filtrar por rol"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value as UserRole | 'ALL');
              }}
              className="h-8 rounded-ctrl border border-border-strong bg-card px-2.5 text-[11px] font-semibold text-t1"
            >
              <option value="ALL">Todos los roles</option>
              {USER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              setModalOpen(true);
            }}
            className="inline-flex h-8.5 items-center gap-1.5 rounded-ctrl bg-t1 px-3 text-xs font-semibold text-card hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Nuevo Usuario</span>
          </button>
        </div>

        {usersQuery.isLoading ? (
          <TableSkeleton rows={6} columns={5} />
        ) : usersQuery.isError ? (
          <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-xs text-t1">
            {usersQuery.error instanceof ApiProblemError
              ? usersQuery.error.detail
              : 'No fue posible cargar la lista de usuarios.'}
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="rounded-ctrl bg-sub px-3 py-6 text-center text-xs text-t2">
            No hay usuarios que coincidan con el filtro actual.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-hairline text-left text-[10px] font-semibold text-muted">
                  <th className="px-2.5 py-2">Nombre / Correo</th>
                  <th className="px-2.5 py-2">Rol</th>
                  <th className="px-2.5 py-2">Sede asignada</th>
                  <th className="px-2.5 py-2">Estado</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => (
                  <tr
                    key={u.id}
                    className="border-b border-hairline last:border-b-0 hover:bg-sub/40"
                  >
                    <td className="px-2.5 py-3">
                      <span className="block font-semibold text-t1">{u.fullName}</span>
                      <span className="mt-0.5 block text-[10px] text-muted">{u.email}</span>
                    </td>
                    <td className="px-2.5 py-3">
                      <span className="inline-flex items-center rounded-chip bg-act px-2 py-1 text-[10px] font-semibold text-t1">
                        {ROLE_LABELS[u.role]}
                      </span>
                    </td>
                    <td className="px-2.5 py-3 text-t2">
                      {u.warehouseId
                        ? (warehouseById.get(u.warehouseId) ?? u.warehouseId)
                        : 'Global / Sin sede'}
                    </td>
                    <td className="px-2.5 py-3">
                      <span className="inline-flex items-center rounded-chip bg-sub px-2 py-0.5 text-[10px] font-semibold text-t2">
                        {u.isActive ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal Nuevo Usuario */}
      {modalOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-t1/45 p-4">
          <div className="flex w-full max-w-115 flex-col gap-3.5 rounded-card border border-t1 bg-card p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-t1">Crear Usuario</h3>
              <button
                type="button"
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
                void form.handleSubmit((values) => {
                  createMutation.mutate(values);
                })(e);
              }}
              className="flex flex-col gap-3"
              noValidate
            >
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-t2">
                  Nombre completo
                </label>
                <input
                  {...form.register('fullName')}
                  placeholder="Pedro Pérez"
                  className="h-9.5 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
                {form.formState.errors.fullName && (
                  <p className="mt-0.5 text-[11px] text-red-700">
                    {form.formState.errors.fullName.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-t2">
                  Correo electrónico
                </label>
                <input
                  type="email"
                  {...form.register('email')}
                  placeholder="usuario@empresa.com"
                  className="h-9.5 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
                {form.formState.errors.email && (
                  <p className="mt-0.5 text-[11px] text-red-700">
                    {form.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-t2">
                  Contraseña inicial (mín. 8 caracteres)
                </label>
                <input
                  type="password"
                  {...form.register('password')}
                  placeholder="••••••••"
                  className="h-9.5 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
                {form.formState.errors.password && (
                  <p className="mt-0.5 text-[11px] text-red-700">
                    {form.formState.errors.password.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-t2">Rol</label>
                  <select
                    {...form.register('role')}
                    className="h-9.5 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                  >
                    {USER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-t2">
                    Sede asignada
                  </label>
                  <select
                    {...form.register('warehouseId')}
                    className="h-9.5 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                  >
                    <option value="">Global / Sin sede</option>
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.code} · {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {createMutation.isError && (
                <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-[11px] text-t1">
                  {createMutation.error instanceof ApiProblemError
                    ? createMutation.error.detail
                    : 'No fue posible crear el usuario.'}
                </div>
              )}

              <div className="mt-1 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                  }}
                  className="h-9.5 rounded-ctrl border border-border-strong bg-card px-4 text-xs font-semibold text-t1 hover:bg-sub"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="h-9.5 rounded-ctrl border border-t1 bg-t1 px-5 text-xs font-semibold text-card hover:opacity-90 disabled:opacity-60"
                >
                  {createMutation.isPending ? 'Creando...' : 'Crear Usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
