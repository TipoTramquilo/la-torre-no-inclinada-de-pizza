import { Suspense, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import {
  Anchor,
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
  Tablet,
  Monitor,
  LogOut,
} from 'lucide-react';
import type {
  AuthUserContract,
  LoginResponseContract,
  UserRole,
  WarehouseContract,
} from '@almacen/contracts';
import { apiClient, setStoredAccessToken, subscribeUnauthorized } from '@/shared/http/http-client';
import { ApiProblemError, getErrorMessage } from '@/shared/http/api-problem-error';
import { useRealtimeSync } from '@/shared/http/use-realtime-sync';
import { LoginScreen } from '@/features/auth/LoginScreen';
import { DocumentPreviewModal } from '@/shared/ui/DocumentPreviewModal';
import { Select } from '@/shared/ui/Select';
import { Spinner } from '@/shared/ui/Spinner';
import { ThemeSwitch } from '@/shared/ui/ThemeSwitch';
import { AppShellContext } from './app-shell-context';

const ROLE_LABELS: Record<UserRole, string> = {
  CUSTOMS_AGENT: 'Agente Aduanal',
  YARD_STAFF: 'Personal de Patio',
  OPERATIONS: 'Operaciones',
  ADMINISTRATION: 'Administración',
  MANAGEMENT: 'Gerencia',
  EXECUTIVE: 'Directiva',
};

const COMPANY_NAV_ITEMS = [
  { to: '/', label: 'Panel General', icon: LayoutDashboard, adminOnly: false, yardAllowed: true },
  {
    to: '/expedientes',
    label: 'Expedientes',
    icon: FolderOpen,
    adminOnly: false,
    yardAllowed: false,
  },
  {
    to: '/contenedores',
    label: 'Contenedores',
    icon: Container,
    adminOnly: false,
    yardAllowed: true,
  },
  { to: '/acarreos', label: 'Acarreos', icon: Truck, adminOnly: false, yardAllowed: true },
  {
    to: '/posicionamiento',
    label: 'Posicionamiento',
    icon: TrafficCone,
    adminOnly: false,
    yardAllowed: false,
  },
  {
    to: '/servicios-patio',
    label: 'Hoja de Servicios',
    icon: ClipboardCheck,
    adminOnly: false,
    yardAllowed: true,
  },
  {
    to: '/catalogo-servicios',
    label: 'Servicios',
    icon: Settings2,
    adminOnly: true,
    yardAllowed: false,
  },
  {
    to: '/preliquidaciones',
    label: 'Preliquidaciones',
    icon: ReceiptText,
    adminOnly: false,
    yardAllowed: false,
  },
  { to: '/usuarios', label: 'Usuarios', icon: Users, adminOnly: true, yardAllowed: false },
  {
    to: '/sedes-puertos',
    label: 'Sedes y Puertos',
    icon: Anchor,
    adminOnly: true,
    yardAllowed: false,
  },
  { to: '/auditoria', label: 'Auditoría', icon: ShieldCheck, adminOnly: true, yardAllowed: false },
] as const;

const AGENT_NAV_ITEMS = [
  { to: '/expedientes', label: 'Mis Expedientes', icon: FolderOpen },
  { to: '/contenedores', label: 'Mis Contenedores', icon: Container },
  { to: '/preliquidaciones', label: 'Preliquidaciones', icon: ReceiptText },
] as const;

const TABLET_TABS = [
  { to: '/contenedores', label: 'Patio', icon: Container, yardAllowed: true },
  { to: '/acarreos', label: 'Acarreos', icon: Truck, yardAllowed: true },
  { to: '/servicios-patio', label: 'Servicios', icon: ClipboardCheck, yardAllowed: true },
  { to: '/posicionamiento', label: 'Posic.', icon: TrafficCone, yardAllowed: false },
  { to: '/expedientes', label: 'Exped.', icon: FolderOpen, yardAllowed: false },
] as const;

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

const THEME_STORAGE_KEY = 'almacen_theme';
const WAREHOUSE_STORAGE_KEY = 'almacen_warehouse_id';
const AUTO_COLLAPSE_MEDIA_QUERY = '(max-width: 1050px)';

function readStoredNightMode(): boolean {
  try {
    return globalThis.localStorage?.getItem(THEME_STORAGE_KEY) === 'dark';
  } catch {
    return false;
  }
}

function readStoredWarehouseId(): string {
  try {
    return globalThis.localStorage?.getItem(WAREHOUSE_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function SessionBootSkeleton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setVisible(true);
    }, 150);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  if (!visible) {
    return <div className="min-h-screen bg-stage" />;
  }

  return (
    <div className="flex min-h-screen bg-stage" role="status" aria-label="Cargando aplicación">
      {/* Sidebar skeleton */}
      <aside className="hidden w-52 shrink-0 flex-col gap-6 border-r border-hairline bg-card/60 p-4 md:flex">
        <div className="flex items-center gap-2.5 px-1">
          <div className="h-7 w-7 animate-pulse rounded-lg bg-border-strong/70" />
          <div className="h-4 w-28 animate-pulse rounded bg-border-strong/60" />
        </div>
        <div className="flex flex-col gap-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="h-8 w-full animate-pulse rounded-md bg-border-strong/40"
              style={{ opacity: 1 - i * 0.08 }}
            />
          ))}
        </div>
      </aside>

      {/* Main area skeleton */}
      <div className="flex flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-hairline bg-card/60 px-6">
          <div className="h-4 w-36 animate-pulse rounded bg-border-strong/50" />
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-32 animate-pulse rounded-md bg-border-strong/40" />
            <div className="h-8 w-8 animate-pulse rounded-full bg-border-strong/50" />
          </div>
        </header>

        <main className="flex flex-1 flex-col gap-5 p-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-shell border border-hairline bg-card/70"
              />
            ))}
          </div>
          <div className="flex-1 animate-pulse rounded-shell border border-hairline bg-card/70" />
        </main>
      </div>
    </div>
  );
}

export function App() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [oauthError, setOauthError] = useState<string | null>(() => consumeOAuthHash().oauthError);
  const [collapsed, setCollapsed] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia(AUTO_COLLAPSE_MEDIA_QUERY).matches,
  );
  const [sidebarTip, setSidebarTip] = useState<{
    label: string;
    top: number;
    left: number;
  } | null>(null);
  const [nightMode, setNightMode] = useState<boolean>(readStoredNightMode);
  const [tabletMode, setTabletMode] = useState(false);
  const [selectedWarehouseId, setSelectedWarehouseIdState] =
    useState<string>(readStoredWarehouseId);
  const [currentUser, setCurrentUser] = useState<AuthUserContract | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mediaQuery = window.matchMedia(AUTO_COLLAPSE_MEDIA_QUERY);
    const handleChange = (event: MediaQueryListEvent) => {
      setCollapsed(event.matches);
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', nightMode);
    try {
      globalThis.localStorage?.setItem(THEME_STORAGE_KEY, nightMode ? 'dark' : 'light');
    } catch {
      // Entornos sin localStorage
    }
  }, [nightMode]);

  const setSelectedWarehouseId = (warehouseId: string) => {
    setSelectedWarehouseIdState(warehouseId);
    try {
      if (warehouseId) {
        globalThis.localStorage?.setItem(WAREHOUSE_STORAGE_KEY, warehouseId);
      } else {
        globalThis.localStorage?.removeItem(WAREHOUSE_STORAGE_KEY);
      }
    } catch {
      // Entornos sin localStorage
    }
  };

  useEffect(() => {
    return subscribeUnauthorized(() => {
      setCurrentUser(null);
      setTabletMode(false);
      setOauthError('Tu sesión ha expirado. Inicia sesión nuevamente.');
      qc.clear();
      void navigate({ to: '/', replace: true });
    });
  }, [qc, navigate]);

  const toggleNightMode = () => {
    setNightMode((prev) => !prev);
  };

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: ({ signal }) => apiClient.get<AuthUserContract>('/auth/me', signal),
    enabled: !currentUser,
  });

  const effectiveUser = currentUser ?? meQuery.data ?? null;
  const isAuthenticated = Boolean(effectiveUser);
  const isCustomsAgent = effectiveUser?.role === 'CUSTOMS_AGENT';
  const isYardStaff = effectiveUser?.role === 'YARD_STAFF';

  useRealtimeSync(isAuthenticated);

  const warehousesQuery = useQuery({
    queryKey: ['warehouses'],
    queryFn: ({ signal }) => apiClient.get<WarehouseContract[]>('/warehouses', signal),
    enabled: isAuthenticated,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const logoutMutation = useMutation({
    mutationFn: () => apiClient.post<void>('/auth/logout', {}),
    onSettled: () => {
      setStoredAccessToken(null);
      setCurrentUser(null);
      setTabletMode(false);
      qc.clear();
      void navigate({ to: '/', replace: true });
    },
  });

  const handleLoginSuccess = (response: LoginResponseContract) => {
    setOauthError(null);
    setCurrentUser(response.user);
    qc.setQueryData(['auth', 'me'], response.user);
    void navigate({
      to: response.user.role === 'CUSTOMS_AGENT' ? '/expedientes' : '/',
      replace: true,
    });
  };

  const canManageAdminViews =
    effectiveUser?.role === 'ADMINISTRATION' ||
    effectiveUser?.role === 'MANAGEMENT' ||
    effectiveUser?.role === 'EXECUTIVE';

  const defaultWarehouseId =
    selectedWarehouseId !== '' ? selectedWarehouseId : (effectiveUser?.warehouseId ?? '');

  const shellContextValue = useMemo(
    () => ({
      isAuthenticated,
      isCustomsAgent,
      isYardStaff,
      canManageAdminViews,
      warehouses: warehousesQuery.data ?? [],
      warehousesIsError: warehousesQuery.isError,
      refetchWarehouses: () => {
        void warehousesQuery.refetch();
      },
      selectedWarehouseId,
      defaultWarehouseId,
    }),
    [
      isAuthenticated,
      isCustomsAgent,
      isYardStaff,
      canManageAdminViews,
      warehousesQuery,
      selectedWarehouseId,
      defaultWarehouseId,
    ],
  );

  // Skeleton del shell con delay de 150ms mientras valida la cookie de sesión
  if (!effectiveUser && meQuery.isLoading) {
    return <SessionBootSkeleton />;
  }

  // Error de red o servidor al validar sesión guardada (no 401)
  if (
    !effectiveUser &&
    meQuery.isError &&
    !(meQuery.error instanceof ApiProblemError && meQuery.error.status === 401)
  ) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stage p-6 text-t1">
        <div className="surface-card w-full max-w-md rounded-shell border border-border-strong bg-card p-6">
          <p className="text-xs font-semibold text-muted">Fondo Negro Primero</p>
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
              className="inline-flex h-9.5 items-center justify-center rounded-ctrl border border-t1 bg-t1 px-4 text-xs font-semibold text-card transition-opacity hover:opacity-90"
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
              className="inline-flex h-9.5 items-center justify-center rounded-ctrl border border-border-strong bg-card px-4 text-xs font-semibold text-t1 transition-colors hover:bg-sub"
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

  const navItems = isCustomsAgent
    ? AGENT_NAV_ITEMS
    : COMPANY_NAV_ITEMS.filter(
        (item) => (!item.adminOnly || canManageAdminViews) && (!isYardStaff || item.yardAllowed),
      );

  const tabletTabs = isYardStaff ? TABLET_TABS.filter((tab) => tab.yardAllowed) : TABLET_TABS;

  const activeItem = navItems.find((item) => item.to === pathname) ?? navItems[0];

  const showSidebarTip = (el: HTMLElement, label: string) => {
    if (!collapsed) return;
    const rect = el.getBoundingClientRect();
    setSidebarTip({
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    });
  };

  const hideSidebarTip = () => {
    setSidebarTip(null);
  };

  return (
    <div className="bg-dots relative isolate flex min-h-screen bg-canvas text-t1">
      <div aria-hidden="true" className="bg-dots-wave">
        <div className="bg-dots-wave-ring" />
      </div>
      {!tabletMode && (
        <aside
          className={`sticky top-0 flex h-dvh shrink-0 flex-col justify-between overflow-hidden border-r border-hairline bg-card p-2.5 transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            collapsed ? 'w-[calc(3.5rem+3px)]' : 'w-52'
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
                  hideSidebarTip();
                  setCollapsed((prev) => !prev);
                }}
                onMouseEnter={(e) => {
                  showSidebarTip(e.currentTarget, 'Expandir menú');
                }}
                onMouseLeave={hideSidebarTip}
                onFocus={(e) => {
                  showSidebarTip(e.currentTarget, 'Expandir menú');
                }}
                onBlur={hideSidebarTip}
                aria-label={collapsed ? 'Expandir menú' : 'Colapsar menú'}
                title={collapsed ? undefined : 'Colapsar'}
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
              onScroll={hideSidebarTip}
              className="-mr-1.5 flex min-h-0 flex-1 flex-col gap-[clamp(0.2rem,0.95dvh,0.5rem)] overflow-y-auto pr-1.5"
              aria-label="Navegación principal"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = item.to === activeItem.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-label={item.label}
                    aria-current={isActive ? 'page' : undefined}
                    onMouseEnter={(e) => {
                      showSidebarTip(e.currentTarget, item.label);
                    }}
                    onMouseLeave={hideSidebarTip}
                    onFocus={(e) => {
                      showSidebarTip(e.currentTarget, item.label);
                    }}
                    onBlur={hideSidebarTip}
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
                  </Link>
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
                      hideSidebarTip();
                      logoutMutation.mutate();
                    }}
                    onMouseEnter={(e) => {
                      showSidebarTip(e.currentTarget, 'Cerrar sesión');
                    }}
                    onMouseLeave={hideSidebarTip}
                    onFocus={(e) => {
                      showSidebarTip(e.currentTarget, 'Cerrar sesión');
                    }}
                    onBlur={hideSidebarTip}
                    aria-label="Cerrar sesión"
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
                className={`flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-ctrl text-t2 transition-opacity duration-150 hover:bg-sub hover:text-t1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-t1 ${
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
        <header className="flex min-h-17 flex-wrap items-center justify-between gap-3 px-4 pt-4 pb-2">
          <h1 className="title-dot-clear ml-1.5 text-2xl font-semibold leading-[1.15] tracking-[-0.02em] text-t1 sm:text-[2rem]">
            {activeItem.label}
          </h1>

          <div className="flex flex-wrap items-center gap-2">
            {!isCustomsAgent && (
              <button
                type="button"
                onClick={() => {
                  const next = !tabletMode;
                  setTabletMode(next);
                  if (next && pathname === '/') {
                    void navigate({ to: '/contenedores' });
                  }
                }}
                className="inline-flex min-h-9.5 items-center gap-2 rounded-ctrl border border-border-strong bg-card px-3.5 py-2 text-xs font-semibold text-t1 transition-colors hover:bg-sub"
              >
                {tabletMode ? (
                  <Monitor className="h-3.5 w-3.5" />
                ) : (
                  <Tablet className="h-3.5 w-3.5" />
                )}
                <span>{tabletMode ? 'Modo Oficina' : 'Modo Tableta'}</span>
              </button>
            )}

            {canManageAdminViews && warehousesQuery.data && warehousesQuery.data.length > 0 && (
              <Select
                aria-label="Seleccionar almacén"
                align="right"
                value={selectedWarehouseId}
                onChange={setSelectedWarehouseId}
                options={[
                  { value: '', label: 'Todas las sedes' },
                  ...warehousesQuery.data.map((wh) => ({
                    value: wh.id,
                    label: `${wh.code} · ${wh.name}`,
                  })),
                ]}
                className="h-9.5 rounded-ctrl border border-border-strong bg-card px-2.5 text-xs font-semibold text-t1 hover:bg-sub"
              />
            )}

            <ThemeSwitch nightMode={nightMode} onToggle={toggleNightMode} />

            {tabletMode && (
              <button
                type="button"
                onClick={() => {
                  logoutMutation.mutate();
                }}
                className="inline-flex min-h-9.5 items-center gap-2 rounded-ctrl border border-border-strong bg-card px-3.5 py-2 text-xs font-semibold text-t1 transition-colors hover:bg-sub"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Salir</span>
              </button>
            )}
          </div>
        </header>

        <main className={`flex flex-1 flex-col gap-4 px-4 pt-2 ${tabletMode ? 'pb-20' : 'pb-4'}`}>
          <AppShellContext.Provider value={shellContextValue}>
            <Suspense
              fallback={
                <div className="flex flex-1 flex-col items-center justify-center gap-2.5 py-12 text-xs text-t2">
                  <Spinner className="h-6 w-6 text-t2" />
                  <span>Cargando vista...</span>
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </AppShellContext.Provider>
        </main>

        {tabletMode && !isCustomsAgent && (
          <nav
            aria-label="Navegación tableta de patio"
            className={`fixed right-0 bottom-0 left-0 z-30 grid gap-2 border-t border-hairline bg-card p-2 ${
              isYardStaff ? 'grid-cols-3' : 'grid-cols-5'
            }`}
          >
            {tabletTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = pathname === tab.to;
              return (
                <Link
                  key={tab.to}
                  to={tab.to}
                  aria-label={tab.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex h-12 items-center justify-center gap-2 rounded-ctrl border text-xs font-semibold transition-colors ${
                    isActive
                      ? 'border-t1 bg-t1 text-card'
                      : 'border-hairline bg-sub text-t2 hover:bg-act hover:text-t1'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="hidden sm:inline">{tab.label}</span>
                </Link>
              );
            })}
          </nav>
        )}
      </div>
      {!tabletMode && collapsed && sidebarTip && (
        <div
          role="tooltip"
          style={{ top: sidebarTip.top, left: sidebarTip.left }}
          className="pointer-events-none fixed z-50 -translate-y-1/2"
        >
          <div
            key={sidebarTip.label}
            className="sidebar-tip-enter select-menu-surface relative rounded-ctrl border border-t1 bg-t1 px-2.5 py-1.5 text-[0.6875rem] font-semibold leading-none whitespace-nowrap text-card"
          >
            <span
              aria-hidden="true"
              className="absolute top-1/2 -left-[4.5px] h-2 w-2 -translate-y-1/2 rotate-45 border-b border-l border-t1 bg-t1"
            />
            <span className="relative">{sidebarTip.label}</span>
          </div>
        </div>
      )}
      <DocumentPreviewModal />
    </div>
  );
}
