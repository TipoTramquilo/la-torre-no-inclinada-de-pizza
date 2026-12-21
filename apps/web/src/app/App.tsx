import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  FolderOpen,
  Container,
  Truck,
  ClipboardCheck,
  ReceiptText,
  TrafficCone,
  Users,
  ShieldCheck,
  Settings2,
  PanelLeftClose,
  Moon,
  Sun,
  Tablet,
  Monitor,
  LogOut,
} from 'lucide-react';
import type {
  AuthUserContract,
  ContainersPageContract,
  ExpedientesPageContract,
  HaulagesPageContract,
  LoginResponseContract,
  PreliquidationsPageContract,
  UserRole,
  WarehouseContract,
} from '@almacen/contracts';
import { formatInt } from '@/shared/format/number';
import {
  apiClient,
  getStoredAccessToken,
  setStoredAccessToken,
  subscribeUnauthorized,
} from '@/shared/http/http-client';
import { getErrorMessage } from '@/shared/http/api-problem-error';
import { useRealtimeSync } from '@/shared/http/use-realtime-sync';
import { KpiStrip } from '@/shared/ui/KpiStrip';
import { LoginScreen } from '@/features/auth/LoginScreen';
import { ExpedientesView } from '@/features/expedientes/ExpedientesView';
import { ContainersView } from '@/features/containers/ContainersView';
import { HaulagesView } from '@/features/haulages/HaulagesView';
import { YardServicesView } from '@/features/yard-services/YardServicesView';
import { PrivateServicesCatalogView } from '@/features/yard-services/PrivateServicesCatalogView';
import { BillingProjectionView } from '@/features/billing-projection/BillingProjectionView';
import { CustomsChannelView } from '@/features/customs-channel/CustomsChannelView';
import { TodayPositioningsPanel } from '@/features/customs-channel/TodayPositioningsPanel';
import { AuditLogsView } from '@/features/audit-logs/AuditLogsView';
import { UsersView } from '@/features/users/UsersView';

const ROLE_LABELS: Record<UserRole, string> = {
  CUSTOMS_AGENT: 'Agente Aduanal',
  YARD_STAFF: 'Personal de Patio',
  OPERATIONS: 'Operaciones',
  ADMINISTRATION: 'Administración',
  MANAGEMENT: 'Gerencia',
  EXECUTIVE: 'Directiva',
};

const COMPANY_NAV_ITEMS = [
  { id: 'overview', label: 'Panel General', icon: LayoutDashboard },
  { id: 'expedientes', label: 'Expedientes', icon: FolderOpen },
  { id: 'containers', label: 'Contenedores', icon: Container },
  { id: 'haulages', label: 'Acarreos', icon: Truck },
  { id: 'customs-channel', label: 'Posicionamiento', icon: TrafficCone },
  { id: 'yard-services', label: 'Hoja de Servicios', icon: ClipboardCheck },
  { id: 'private-services', label: 'Servicios', icon: Settings2 },
  { id: 'billing', label: 'Preliquidaciones', icon: ReceiptText },
  { id: 'users', label: 'Usuarios', icon: Users },
  { id: 'audit-logs', label: 'Auditoría', icon: ShieldCheck },
] as const;

const AGENT_NAV_ITEMS = [
  { id: 'expedientes', label: 'Mis Expedientes', icon: FolderOpen },
  { id: 'containers', label: 'Mis Contenedores', icon: Container },
  { id: 'billing', label: 'Preliquidaciones', icon: ReceiptText },
] as const;

const TABLET_TABS = [
  { id: 'containers', label: 'Patio', icon: Container },
  { id: 'haulages', label: 'Acarreos', icon: Truck },
  { id: 'yard-services', label: 'Servicios', icon: ClipboardCheck },
  { id: 'customs-channel', label: 'Posic.', icon: TrafficCone },
  { id: 'expedientes', label: 'Exped.', icon: FolderOpen },
] as const;

type NavId = (typeof COMPANY_NAV_ITEMS)[number]['id'];

function consumeOAuthHash(): { oauthError: string | null } {
  if (typeof window === 'undefined' || !window.location.hash) {
    return { oauthError: null };
  }
  const params = new URLSearchParams(window.location.hash.slice(1));
  const token = params.get('oauth_token');
  const error = params.get('oauth_error');
  if (!token && !error) {
    return { oauthError: null };
  }
  if (token) {
    setStoredAccessToken(token);
  }
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  return { oauthError: error };
}

export function App() {
  const qc = useQueryClient();
  const [oauthError, setOauthError] = useState<string | null>(() => consumeOAuthHash().oauthError);
  const [activeNav, setActiveNav] = useState<NavId>('overview');
  const [collapsed, setCollapsed] = useState(false);
  const [nightMode, setNightMode] = useState(false);
  const [tabletMode, setTabletMode] = useState(false);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<AuthUserContract | null>(null);

  useEffect(() => {
    return subscribeUnauthorized(() => {
      setCurrentUser(null);
      setTabletMode(false);
      setActiveNav('overview');
      setOauthError('Tu sesión ha expirado. Inicia sesión nuevamente.');
      qc.clear();
    });
  }, [qc]);

  const toggleNightMode = () => {
    const next = !nightMode;
    setNightMode(next);
    document.documentElement.classList.toggle('dark', next);
  };

  const hasToken = Boolean(getStoredAccessToken());
  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: ({ signal }) => apiClient.get<AuthUserContract>('/auth/me', signal),
    enabled: hasToken && !currentUser,
    retry: false,
  });

  const effectiveUser = currentUser ?? meQuery.data ?? null;
  const isAuthenticated = Boolean(effectiveUser);
  const isCustomsAgent = effectiveUser?.role === 'CUSTOMS_AGENT';

  useRealtimeSync(isAuthenticated);

  const warehousesQuery = useQuery({
    queryKey: ['warehouses'],
    queryFn: ({ signal }) => apiClient.get<WarehouseContract[]>('/warehouses', signal),
    enabled: isAuthenticated,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const overviewExpedientes = useQuery({
    queryKey: ['expedientes', 'overview'],
    queryFn: ({ signal }) => apiClient.get<ExpedientesPageContract>('/expedientes?limit=1', signal),
    enabled: isAuthenticated && !isCustomsAgent && activeNav === 'overview',
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const overviewContainers = useQuery({
    queryKey: ['containers', 'overview'],
    queryFn: ({ signal }) => apiClient.get<ContainersPageContract>('/containers?limit=1', signal),
    enabled: isAuthenticated && !isCustomsAgent && activeNav === 'overview',
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const overviewHaulages = useQuery({
    queryKey: ['haulages', 'overview'],
    queryFn: ({ signal }) => apiClient.get<HaulagesPageContract>('/haulages?limit=1', signal),
    enabled: isAuthenticated && !isCustomsAgent && activeNav === 'overview',
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const overviewPreliquidations = useQuery({
    queryKey: ['preliquidations', 'overview'],
    queryFn: ({ signal }) =>
      apiClient.get<PreliquidationsPageContract>('/preliquidations?limit=1', signal),
    enabled: isAuthenticated && !isCustomsAgent && activeNav === 'overview',
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const logoutMutation = useMutation({
    mutationFn: () => apiClient.post<void>('/auth/logout', {}),
    onSettled: () => {
      setStoredAccessToken(null);
      setCurrentUser(null);
      setTabletMode(false);
      setActiveNav('overview');
      qc.clear();
    },
  });

  const handleLoginSuccess = (response: LoginResponseContract) => {
    setOauthError(null);
    setCurrentUser(response.user);
    qc.setQueryData(['auth', 'me'], response.user);
    setActiveNav(response.user.role === 'CUSTOMS_AGENT' ? 'expedientes' : 'overview');
  };

  // Pantalla de carga mientras valida sesión guardada
  if (hasToken && !effectiveUser && meQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stage text-xs text-t2">
        Verificando sesión...
      </div>
    );
  }

  // Error de red o servidor al validar sesión guardada (no 401)
  if (hasToken && !effectiveUser && meQuery.isError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stage p-6 text-t1">
        <div className="w-full max-w-md rounded-shell border border-border-strong bg-card p-6 shadow-sm">
          <span className="text-xs font-bold tracking-[0.2em] text-muted">FNP</span>
          <h1 className="mt-1 text-lg font-semibold text-t1">No se pudo verificar tu sesión</h1>
          <p className="mt-2 text-xs text-t2">
            {getErrorMessage(
              meQuery.error,
              'No fue posible conectar con el servidor. Intenta nuevamente.',
            )}
          </p>
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void meQuery.refetch();
              }}
              className="inline-flex h-9.5 items-center justify-center rounded-ctrl border border-t1 bg-t1 px-4 text-xs font-semibold text-card hover:opacity-90"
            >
              Reintentar
            </button>
            <button
              type="button"
              onClick={() => {
                setStoredAccessToken(null);
                setCurrentUser(null);
                qc.clear();
              }}
              className="inline-flex h-9.5 items-center justify-center rounded-ctrl border border-border-strong bg-card px-4 text-xs font-semibold text-t1 hover:bg-sub"
            >
              Ir al inicio de sesión
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Pantalla de Login dedicada cuando no hay sesión activa
  if (!effectiveUser) {
    return (
      <LoginScreen
        nightMode={nightMode}
        oauthError={oauthError}
        onToggleNightMode={toggleNightMode}
        onSuccess={handleLoginSuccess}
      />
    );
  }

  const canManageAdminViews =
    effectiveUser.role === 'ADMINISTRATION' ||
    effectiveUser.role === 'MANAGEMENT' ||
    effectiveUser.role === 'EXECUTIVE';
  const navItems = isCustomsAgent
    ? AGENT_NAV_ITEMS
    : COMPANY_NAV_ITEMS.filter(
        (item) =>
          (item.id !== 'audit-logs' && item.id !== 'users' && item.id !== 'private-services') ||
          canManageAdminViews,
      );
  const resolvedNav: NavId = navItems.some((item) => item.id === activeNav)
    ? activeNav
    : navItems[0].id;
  const activeItem = navItems.find((item) => item.id === resolvedNav) ?? navItems[0];

  const inYardCount = overviewContainers.data?.summary?.inYard ?? 0;
  const activeHaulagesCount = overviewHaulages.data?.summary?.active ?? 0;
  const openExpedientesCount =
    (overviewExpedientes.data?.summary?.open ?? 0) +
    (overviewExpedientes.data?.summary?.seniatSubmitted ?? 0);
  const pendingPreliquidationsCount = overviewPreliquidations.data?.summary?.issued ?? 0;

  return (
    <div className="flex min-h-screen bg-canvas text-t1">
      {!tabletMode && (
        <aside
          className={`sticky top-0 flex h-dvh shrink-0 flex-col justify-between overflow-hidden border-r border-hairline bg-card p-2.5 transition-[width] duration-200 ease-out ${
            collapsed ? 'w-[calc(3.5rem+3px)]' : 'w-49'
          }`}
        >
          <div className="flex min-h-0 flex-1 flex-col gap-2.5">
            <div className="flex h-9.5 shrink-0 items-center overflow-hidden">
              <div className="min-w-0 flex-1 overflow-hidden">
                <strong
                  className={`block truncate whitespace-nowrap pl-2 text-[0.78125rem] font-semibold tracking-tight text-t1 transition-opacity duration-150 ${
                    collapsed ? 'opacity-0' : 'opacity-100'
                  }`}
                >
                  Fondo Negro Primero
                </strong>
              </div>

              <button
                type="button"
                onClick={() => {
                  setCollapsed((prev) => !prev);
                }}
                aria-label={collapsed ? 'Expandir menú' : 'Colapsar menú'}
                title={collapsed ? 'Expandir' : 'Colapsar'}
                className="flex size-9.5 shrink-0 items-center justify-center rounded-ctrl text-t2 transition-colors hover:bg-sub hover:text-t1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-t1"
              >
                <PanelLeftClose
                  className={`h-4 w-4 transition-transform duration-200 ease-out ${
                    collapsed ? 'rotate-180' : 'rotate-0'
                  }`}
                />
              </button>
            </div>

            <hr className="m-0 h-0 w-full shrink-0 border-0 border-t border-hairline" />

            <nav
              className="-mr-1.5 flex min-h-0 flex-1 flex-col gap-[clamp(0.2rem,0.95dvh,0.5rem)] overflow-y-auto pr-1.5"
              aria-label="Navegación principal"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = item.id === resolvedNav;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                    }}
                    title={item.label}
                    className={`flex h-[clamp(1.95rem,5.2dvh,2.5rem)] w-full shrink-0 items-center gap-2.5 overflow-hidden rounded-ctrl border px-2.5 text-left text-xs transition-colors ${
                      isActive
                        ? 'border-border-strong bg-sub font-semibold text-t1'
                        : 'border-transparent bg-transparent font-medium text-t2 hover:bg-sub/60 hover:text-t1'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span
                      className={`truncate whitespace-nowrap transition-opacity duration-150 ${
                        collapsed ? 'opacity-0' : 'opacity-100'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 flex-col gap-2.5 pt-2.5">
            <hr className="m-0 h-0 w-full shrink-0 border-0 border-t border-hairline" />

            <div className="flex items-center gap-2 overflow-hidden pl-0.5">
              <div className="group relative size-8.5 shrink-0">
                <div
                  className={`flex size-8.5 items-center justify-center rounded-full border border-border-strong bg-sub text-[0.625rem] font-semibold text-t2 transition-opacity duration-200 ${
                    collapsed ? 'group-hover:opacity-0 group-focus-within:opacity-0' : ''
                  }`}
                >
                  {effectiveUser.fullName.slice(0, 2).toUpperCase()}
                </div>
                {collapsed && (
                  <button
                    type="button"
                    onClick={() => {
                      logoutMutation.mutate();
                    }}
                    aria-label="Cerrar sesión"
                    title="Salir"
                    className="absolute inset-0 flex cursor-pointer items-center justify-center rounded-ctrl text-t2 opacity-0 transition-opacity duration-200 hover:bg-sub hover:text-t1 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-t1"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div
                className={`min-w-0 flex-1 overflow-hidden whitespace-nowrap transition-opacity duration-150 ${
                  collapsed ? 'opacity-0' : 'opacity-100'
                }`}
              >
                <strong className="block truncate text-[0.6875rem] text-t1">
                  {effectiveUser.fullName}
                </strong>
                <span className="block truncate text-[0.625rem] text-muted">
                  {ROLE_LABELS[effectiveUser.role]}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  logoutMutation.mutate();
                }}
                aria-label="Cerrar sesión"
                title="Salir"
                className={`flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-ctrl text-t2 transition-all duration-150 hover:bg-sub hover:text-t1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-t1 ${
                  collapsed ? 'pointer-events-none opacity-0' : 'opacity-100'
                }`}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 pt-4 pb-1.5">
          <h1 className="pl-1.5 text-[1.75rem] font-semibold leading-tight tracking-tight text-t1">
            {activeItem.label}
          </h1>

          <div className="flex flex-wrap items-center gap-2">
            {!isCustomsAgent && warehousesQuery.data && warehousesQuery.data.length > 0 && (
              <select
                aria-label="Seleccionar almacén"
                value={selectedWarehouseId}
                onChange={(e) => {
                  setSelectedWarehouseId(e.target.value);
                }}
                className="h-9.5 rounded-ctrl border border-border-strong bg-card px-2.5 text-xs font-semibold text-t1"
              >
                <option value="">Todas las sedes</option>
                {warehousesQuery.data.map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.code} · {wh.name}
                  </option>
                ))}
              </select>
            )}

            {!isCustomsAgent && (
              <button
                type="button"
                onClick={() => {
                  const next = !tabletMode;
                  setTabletMode(next);
                  if (next && resolvedNav === 'overview') {
                    setActiveNav('containers');
                  }
                }}
                className="inline-flex min-h-9.5 items-center gap-2 rounded-ctrl border border-border-strong bg-card px-3.5 py-2 text-xs font-semibold text-t1 hover:bg-sub"
              >
                {tabletMode ? (
                  <Monitor className="h-3.5 w-3.5" />
                ) : (
                  <Tablet className="h-3.5 w-3.5" />
                )}
                <span>{tabletMode ? 'Modo Oficina' : 'Modo Tableta'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleNightMode}
              className="inline-flex min-h-9.5 items-center gap-2 rounded-ctrl border border-border-strong bg-card px-3.5 py-2 text-xs font-semibold text-t1 hover:bg-sub"
            >
              {nightMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{nightMode ? 'Claro' : 'Nocturno'}</span>
            </button>

            {tabletMode && (
              <button
                type="button"
                onClick={() => {
                  logoutMutation.mutate();
                }}
                className="inline-flex min-h-9.5 items-center gap-2 rounded-ctrl border border-border-strong bg-card px-3.5 py-2 text-xs font-semibold text-t1 hover:bg-sub"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Salir</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex flex-1 flex-col gap-2.5 p-2.5 px-4 pb-20">
          {resolvedNav === 'expedientes' ? (
            <ExpedientesView
              isAuthenticated={isAuthenticated}
              warehouses={warehousesQuery.data ?? []}
              defaultWarehouseId={
                selectedWarehouseId !== '' ? selectedWarehouseId : (effectiveUser.warehouseId ?? '')
              }
            />
          ) : resolvedNav === 'containers' ? (
            <ContainersView isAuthenticated={isAuthenticated} />
          ) : resolvedNav === 'haulages' ? (
            <HaulagesView isAuthenticated={isAuthenticated} />
          ) : resolvedNav === 'customs-channel' ? (
            <CustomsChannelView isAuthenticated={isAuthenticated} />
          ) : resolvedNav === 'yard-services' ? (
            <YardServicesView
              isAuthenticated={isAuthenticated}
              defaultWarehouseId={
                selectedWarehouseId !== '' ? selectedWarehouseId : (effectiveUser.warehouseId ?? '')
              }
              canManageCatalog={canManageAdminViews}
              onOpenCatalogAdmin={() => {
                setActiveNav('private-services');
              }}
            />
          ) : resolvedNav === 'private-services' ? (
            <PrivateServicesCatalogView
              isAuthenticated={isAuthenticated}
              warehouses={warehousesQuery.data ?? []}
              defaultWarehouseId={
                selectedWarehouseId !== '' ? selectedWarehouseId : (effectiveUser.warehouseId ?? '')
              }
            />
          ) : resolvedNav === 'billing' ? (
            <BillingProjectionView isAuthenticated={isAuthenticated} />
          ) : resolvedNav === 'users' ? (
            <UsersView isAuthenticated={isAuthenticated} />
          ) : resolvedNav === 'audit-logs' ? (
            <AuditLogsView isAuthenticated={isAuthenticated} />
          ) : (
            <div className="flex flex-col gap-2.5">
              {(overviewExpedientes.isError ||
                overviewContainers.isError ||
                overviewHaulages.isError ||
                overviewPreliquidations.isError ||
                warehousesQuery.isError) && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-ctrl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
                >
                  <span>
                    No se pudieron cargar algunos indicadores del panel. Los valores mostrados
                    pueden estar incompletos.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void overviewExpedientes.refetch();
                      void overviewContainers.refetch();
                      void overviewHaulages.refetch();
                      void overviewPreliquidations.refetch();
                      void warehousesQuery.refetch();
                    }}
                    className="rounded-ctrl border border-red-400/60 bg-card px-2.5 py-1 text-[0.6875rem] font-semibold text-t1 hover:bg-sub"
                  >
                    Reintentar
                  </button>
                </div>
              )}
              <KpiStrip
                items={[
                  {
                    id: 'expedientes',
                    label: 'Expedientes Activos',
                    icon: FolderOpen,
                    value: formatInt(openExpedientesCount),
                    caption: 'Abiertos y en trámite SENIAT',
                    loading: overviewExpedientes.isLoading,
                  },
                  {
                    id: 'containers',
                    label: 'Contenedores en Patio',
                    icon: Container,
                    value: formatInt(inYardCount),
                    caption: 'Inventario físico actual',
                    loading: overviewContainers.isLoading,
                  },
                  {
                    id: 'haulages',
                    label: 'Acarreos en Curso',
                    icon: Truck,
                    value: formatInt(activeHaulagesCount),
                    caption: 'Unidades en tránsito',
                    loading: overviewHaulages.isLoading,
                  },
                  {
                    id: 'billing',
                    label: 'Preliquidaciones Pendientes',
                    icon: ReceiptText,
                    value: formatInt(pendingPreliquidationsCount),
                    caption: 'Por registrar pago',
                    loading: overviewPreliquidations.isLoading,
                  },
                ]}
              />

              <TodayPositioningsPanel
                isAuthenticated={isAuthenticated}
                warehouseId={selectedWarehouseId !== '' ? selectedWarehouseId : undefined}
                onOpenPositioning={() => {
                  setActiveNav('customs-channel');
                }}
              />
            </div>
          )}
        </main>

        {tabletMode && !isCustomsAgent && (
          <nav
            aria-label="Navegación tableta de patio"
            className="fixed right-0 bottom-0 left-0 z-30 grid grid-cols-5 gap-2 border-t border-hairline bg-card p-2"
          >
            {TABLET_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = resolvedNav === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveNav(tab.id);
                  }}
                  className={`flex h-12 items-center justify-center gap-2 rounded-ctrl border text-xs font-semibold ${
                    isActive
                      ? 'border-t1 bg-t1 text-card'
                      : 'border-hairline bg-sub text-t2 hover:bg-act hover:text-t1'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </div>
  );
}
