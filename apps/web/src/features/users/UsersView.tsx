import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Briefcase, Building2, Plus, Search, UserCheck, Users, X } from 'lucide-react';
import {
  USER_ROLES,
  type AuthUserContract,
  type UserRole,
  type WarehouseContract,
} from '@almacen/contracts';
import { apiClient } from '@/shared/http/http-client';
import { KpiStrip } from '@/shared/ui/KpiStrip';
import { Select } from '@/shared/ui/Select';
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
      <KpiStrip
        items={[
          {
            id: 'total-users',
            label: 'Total Usuarios',
            icon: Users,
            value: formatInt(allUsers.length),
            caption: 'Cuentas registradas',
            loading: usersQuery.isLoading,
          },
          {
            id: 'internal',
            label: 'Personal Interno',
            icon: Briefcase,
            value: formatInt(internalCount),
            caption: 'Empresa y operación',
            loading: usersQuery.isLoading,
          },
          {
            id: 'agents',
            label: 'Agentes Aduanales',
            icon: Building2,
            value: formatInt(agentsCount),
            caption: 'Portal externo',
            loading: usersQuery.isLoading,
          },
          {
            id: 'active',
            label: 'Activos',
            icon: UserCheck,
            value: formatInt(activeCount),
            caption: 'Con acceso habilitado',
            loading: usersQuery.isLoading,
          },
        ]}
      />

      {/* Tabla de Usuarios */}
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
                placeholder="Buscar nombre o correo..."
                className="h-8 w-full rounded-ctrl border border-border-strong bg-canvas pr-3 pl-8 text-xs text-t1 placeholder:text-t3 focus:border-t1 sm:min-w-64"
              />
            </div>

            <Select
              aria-label="Filtrar por rol"
              value={roleFilter}
              onChange={(val) => {
                setRoleFilter(val as UserRole | 'ALL');
              }}
              options={[
                { value: 'ALL', label: 'Todos los roles' },
                ...USER_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] })),
              ]}
              className="h-8 rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs font-medium text-t1 hover:bg-sub/60"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setModalOpen(true);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-t1 bg-t1 px-3 text-xs font-semibold text-card hover:opacity-90"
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
          <div className="-mx-5 overflow-x-auto">
            <table className="table-bleed w-full text-xs">
              <thead>
                <tr className="text-left text-[0.625rem] font-semibold text-muted">
                  <th className="w-[34%] py-2.5 pr-3 pl-5">Nombre / Correo</th>
                  <th className="w-[22%] px-3 py-2.5">Rol</th>
                  <th className="w-[28%] px-3 py-2.5">Sede asignada</th>
                  <th className="w-[16%] py-2.5 pr-5 pl-3 text-right">Estado</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="transition-colors hover:bg-sub/40">
                    <td className="py-3 pr-3 pl-5">
                      <span className="block font-semibold text-t1">{u.fullName}</span>
                      <span className="mt-0.5 block text-[0.65625rem] text-muted">{u.email}</span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center rounded-chip bg-act px-2 py-0.5 text-[0.65625rem] font-semibold text-t1">
                        {ROLE_LABELS[u.role]}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-t2">
                      {u.warehouseId
                        ? (warehouseById.get(u.warehouseId) ?? u.warehouseId)
                        : 'Global / Sin sede'}
                    </td>
                    <td className="py-3 pr-5 pl-3 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-chip px-2 py-0.5 text-[0.65625rem] font-semibold ${
                          u.isActive
                            ? 'bg-channel-green/22 text-[#14532d] dark:bg-channel-green/14 dark:text-[#6ee7a0]'
                            : 'bg-channel-red/20 text-[#991b1b] dark:bg-channel-red/16 dark:text-[#fca5a5]'
                        }`}
                      >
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
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Crear Usuario"
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 dark:bg-black/65"
        >
          <div className="flex w-full max-w-115 flex-col gap-3.5 rounded-card border border-border-strong bg-card p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-t1">Crear Usuario</h3>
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
                void form.handleSubmit((values) => {
                  createMutation.mutate(values);
                })(e);
              }}
              className="flex flex-col gap-3"
              noValidate
            >
              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Nombre completo
                </label>
                <input
                  {...form.register('fullName')}
                  placeholder="Pedro Pérez"
                  className="h-9.5 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
                {form.formState.errors.fullName && (
                  <p className="mt-0.5 text-[0.6875rem] text-red-700 dark:text-red-400">
                    {form.formState.errors.fullName.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Correo electrónico
                </label>
                <input
                  type="email"
                  {...form.register('email')}
                  placeholder="usuario@empresa.com"
                  className="h-9.5 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
                {form.formState.errors.email && (
                  <p className="mt-0.5 text-[0.6875rem] text-red-700 dark:text-red-400">
                    {form.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                  Contraseña inicial (mín. 8 caracteres)
                </label>
                <input
                  type="password"
                  {...form.register('password')}
                  placeholder="••••••••"
                  className="h-9.5 w-full rounded-ctrl border border-border-strong bg-canvas px-3 text-xs text-t1"
                />
                {form.formState.errors.password && (
                  <p className="mt-0.5 text-[0.6875rem] text-red-700 dark:text-red-400">
                    {form.formState.errors.password.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">Rol</label>
                  <Controller
                    control={form.control}
                    name="role"
                    render={({ field }) => (
                      <Select
                        aria-label="Rol"
                        value={field.value}
                        onChange={field.onChange}
                        options={USER_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
                        className="h-9.5 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                      />
                    )}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[0.6875rem] font-semibold text-t2">
                    Sede asignada
                  </label>
                  <Controller
                    control={form.control}
                    name="warehouseId"
                    render={({ field }) => (
                      <Select
                        aria-label="Sede asignada"
                        value={field.value}
                        onChange={field.onChange}
                        options={[
                          { value: '', label: 'Global / Sin sede' },
                          ...warehouses.map((w) => ({
                            value: w.id,
                            label: `${w.code} · ${w.name}`,
                          })),
                        ]}
                        className="h-9.5 w-full rounded-ctrl border border-border-strong bg-canvas px-2.5 text-xs text-t1"
                      />
                    )}
                  />
                </div>
              </div>

              {createMutation.isError && (
                <div className="rounded-ctrl border border-border-strong bg-sub px-3 py-2 text-[0.6875rem] text-t1">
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
