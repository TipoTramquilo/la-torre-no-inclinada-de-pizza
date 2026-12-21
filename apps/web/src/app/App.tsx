import { useState } from 'react';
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
  PanelLeftClose,
  PanelLeftOpen,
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
  HaulageContract,
  LoginResponseContract,
  PreliquidationsPageContract,
  UserRole,
  WarehouseContract,
} from '@almacen/contracts';
import { formatInt } from '@/shared/format/number';
import { apiClient, getStoredAccessToken, setStoredAccessToken } from '@/shared/http/http-client';
import { useRealtimeSync } from '@/shared/http/use-realtime-sync';
import { KpiValueSkeleton } from '@/shared/ui/Skeleton';
import { LoginScreen } from '@/features/auth/LoginScreen';
import { ExpedientesView } from '@/features/expedientes/ExpedientesView';
import { ContainersView } from '@/features/containers/ContainersView';
import { HaulagesView } from '@/features/haulages/HaulagesView';
import { YardServicesView } from '@/features/yard-services/YardServicesView';
import { BillingProjectionView } from '@/features/billing-projection/BillingProjectionView';
import { CustomsChannelView } from '@/features/customs-channel/CustomsChannelView';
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
    retry: false,
  });

  const overviewExpedientes = useQuery({
    queryKey: ['expedientes', 'overview'],
    queryFn: ({ signal }) => apiClient.get<ExpedientesPageContract>('/expedientes?limit=1', signal),
    enabled: isAuthenticated && !isCustomsAgent && activeNav === 'overview',
    retry: false,
  });

  const overviewContainers = useQuery({
    queryKey: ['containers', 'overview'],
    queryFn: ({ signal }) => apiClient.get<ContainersPageContract>('/containers?limit=1', signal),
    enabled: isAuthenticated && !isCustomsAgent && activeNav === 'overview',
    retry: false,
  });

  const overviewHaulages = useQuery({
    queryKey: ['haulages', 'ALL', ''],
    queryFn: ({ signal }) => apiClient.get<HaulageContract[]>('/haulages', signal),
    enabled: isAuthenticated && !isCustomsAgent && activeNav === 'overview',
    retry: false,
  });

  const overviewPreliquidations = useQuery({
    queryKey: ['preliquidations', 'overview'],
    queryFn: ({ signal }) =>
      apiClient.get<PreliquidationsPageContract>('/preliquidations?limit=1', signal),
    enabled: isAuthenticated && !isCustomsAgent && activeNav === 'overview',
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
        (item) => (item.id !== 'audit-logs' && item.id !== 'users') || canManageAdminViews,
      );
  const resolvedNav: NavId = navItems.some((item) => item.id === activeNav)
    ? activeNav
    : navItems[0].id;
  const activeItem = navItems.find((item) => item.id === resolvedNav) ?? navItems[0];

  const inYardCount = overviewContainers.data?.summary?.inYard ?? 0;
  const activeHaulagesCount = (overviewHaulages.data ?? []).filter(
    (h) => h.status !== 'ARRIVED_AT_YARD',
  ).length;
  const openExpedientesCount =
    (overviewExpedientes.data?.summary?.open ?? 0) +
    (overviewExpedientes.data?.summary?.seniatSubmitted ?? 0);
  const pendingPreliquidationsCount = overviewPreliquidations.data?.summary?.issued ?? 0;

  return (
    <div className="flex min-h-screen bg-canvas text-t1">
      {!tabletMode && (
        <aside
          className={`flex shrink-0 flex-col justify-between border-r border-hairline bg-card p-2.5 transition-[width] duration-150 ${
            collapsed ? 'w-15.5 px-2' : 'w-49'
          }`}
        >
          <div className="flex flex-col gap-2.5">
            <div
              className={`flex items-center gap-2.5 border-b border-hairline pb-2.5 ${
                collapsed ? 'justify-center px-0' : 'px-1'
              }`}
            >
              <div className="flex size-8.5 shrink-0 items-center justify-center rounded-ctrl bg-t1 text-xs font-bold tracking-wider text-card">
                FNP
              </div>
              {!collapsed && (
                <div className="overflow-hidden whitespace-nowrap">
                  <strong className="block text-xs font-semibold text-t1">FNP</strong>
                  <span className="block text-[10px] text-muted">
                    {isCustomsAgent ? 'Portal del Agente' : 'Patio y Almacén'}
                  </span>
                </div>
              )}
            </div>

            <nav className="flex flex-col gap-1" aria-label="Navegación principal">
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
                    className={`flex h-9.5 w-full items-center gap-2.5 rounded-ctrl border text-left text-xs transition-colors ${
                      collapsed ? 'justify-center px-0' : 'px-2.5'
                    } ${
                      isActive
                        ? 'border-t1 bg-act font-semibold text-t1'
                        : 'border-transparent bg-transparent font-medium text-t2 hover:bg-sub hover:text-t1'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex flex-col gap-2.5 pt-2.5">
            <button
              type="button"
              onClick={() => {
                setCollapsed((prev) => !prev);
              }}
              className={`flex h-8.5 items-center gap-2 rounded-ctrl border border-border-strong bg-sub text-[11px] font-semibold text-t2 hover:bg-act hover:text-t1 ${
                collapsed ? 'justify-center px-0' : 'px-2.5'
              }`}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <>
                  <PanelLeftClose className="h-3.5 w-3.5 shrink-0" />
                  <span>Colapsar</span>
                </>
              )}
            </button>

            <div className="h-px bg-hairline" />

            <div className={`flex items-center gap-2.5 ${collapsed ? 'justify-center' : 'px-1'}`}>
              <div className="flex size-8.5 shrink-0 items-center justify-center rounded-full border border-border-strong bg-sub text-[10px] font-semibold text-t2">
                {effectiveUser.fullName.slice(0, 2).toUpperCase()}
              </div>
              {!collapsed && (
                <div className="min-w-0 flex-1 overflow-hidden whitespace-nowrap">
                  <strong className="block truncate text-[11px] text-t1">
                    {effectiveUser.fullName}
                  </strong>
                  <span className="block truncate text-[10px] text-muted">
                    {ROLE_LABELS[effectiveUser.role]}
                  </span>
                </div>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 pt-4 pb-1.5">
          <h1 className="pl-1.5 text-[26px] font-semibold leading-tight tracking-tight text-t1">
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
            <YardServicesView isAuthenticated={isAuthenticated} />
          ) : resolvedNav === 'billing' ? (
            <BillingProjectionView isAuthenticated={isAuthenticated} />
          ) : resolvedNav === 'users' ? (
            <UsersView isAuthenticated={isAuthenticated} />
          ) : resolvedNav === 'audit-logs' ? (
            <AuditLogsView isAuthenticated={isAuthenticated} />
          ) : (
            <div className="flex flex-col gap-2.5">
              <section className="grid grid-cols-1 rounded-card border border-hairline bg-card sm:grid-cols-2 lg:grid-cols-4">
                <button
                  type="button"
                  onClick={() => {
                    setActiveNav('expedientes');
                  }}
                  className="flex min-h-26 flex-col justify-between p-4 text-left hover:bg-sub/40"
                >
                  <span className="text-[11px] text-muted">Expedientes Activos</span>
                  {overviewExpedientes.isLoading ? (
                    <KpiValueSkeleton />
                  ) : (
                    <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
                      {formatInt(openExpedientesCount)}
                    </strong>
                  )}
                  <span className="text-[10.5px] text-t3">Abiertos y en trámite SENIAT</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveNav('containers');
                  }}
                  className="flex min-h-26 flex-col justify-between border-t border-hairline p-4 text-left hover:bg-sub/40 sm:border-t-0 sm:border-l"
                >
                  <span className="text-[11px] text-muted">Contenedores en Patio</span>
                  {overviewContainers.isLoading ? (
                    <KpiValueSkeleton />
                  ) : (
                    <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
                      {formatInt(inYardCount)}
                    </strong>
                  )}
                  <span className="text-[10.5px] text-t3">Inventario físico actual</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveNav('haulages');
                  }}
                  className="flex min-h-26 flex-col justify-between border-t border-hairline p-4 text-left hover:bg-sub/40 lg:border-t-0 lg:border-l"
                >
                  <span className="text-[11px] text-muted">Acarreos en Curso</span>
                  {overviewHaulages.isLoading ? (
                    <KpiValueSkeleton />
                  ) : (
                    <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
                      {formatInt(activeHaulagesCount)}
                    </strong>
                  )}
                  <span className="text-[10.5px] text-t3">Unidades en tránsito</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveNav('billing');
                  }}
                  className="flex min-h-26 flex-col justify-between border-t border-hairline p-4 text-left hover:bg-sub/40 sm:border-l lg:border-t-0"
                >
                  <span className="text-[11px] text-muted">Preliquidaciones Pendientes</span>
                  {overviewPreliquidations.isLoading ? (
                    <KpiValueSkeleton />
                  ) : (
                    <strong className="text-[34px] font-semibold leading-none tracking-tight text-t1 tabular-nums">
                      {formatInt(pendingPreliquidationsCount)}
                    </strong>
                  )}
                  <span className="text-[10.5px] text-t3">Por registrar pago</span>
                </button>
              </section>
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
