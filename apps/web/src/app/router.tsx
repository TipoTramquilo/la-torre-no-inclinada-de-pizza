import { lazy } from 'react';
import {
  createRootRoute,
  createRoute,
  createRouter,
  Navigate,
  useNavigate,
} from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Container, FolderOpen, ReceiptText, Truck } from 'lucide-react';
import type { OverviewSummaryContract } from '@almacen/contracts';
import { formatInt } from '@/shared/format/number';
import { apiClient } from '@/shared/http/http-client';
import { KpiStrip } from '@/shared/ui/KpiStrip';
import { TodayPositioningsPanel } from '@/features/customs-channel/TodayPositioningsPanel';
import { App } from './App';
import { useAppShell } from './app-shell-context';

const ExpedientesView = lazy(async () => {
  const m = await import('@/features/expedientes/ExpedientesView');
  return { default: m.ExpedientesView };
});
const ContainersView = lazy(async () => {
  const m = await import('@/features/containers/ContainersView');
  return { default: m.ContainersView };
});
const HaulagesView = lazy(async () => {
  const m = await import('@/features/haulages/HaulagesView');
  return { default: m.HaulagesView };
});
const YardServicesView = lazy(async () => {
  const m = await import('@/features/yard-services/YardServicesView');
  return { default: m.YardServicesView };
});
const PrivateServicesCatalogView = lazy(async () => {
  const m = await import('@/features/yard-services/PrivateServicesCatalogView');
  return { default: m.PrivateServicesCatalogView };
});
const BillingProjectionView = lazy(async () => {
  const m = await import('@/features/billing-projection/BillingProjectionView');
  return { default: m.BillingProjectionView };
});
const CustomsChannelView = lazy(async () => {
  const m = await import('@/features/customs-channel/CustomsChannelView');
  return { default: m.CustomsChannelView };
});
const AuditLogsView = lazy(async () => {
  const m = await import('@/features/audit-logs/AuditLogsView');
  return { default: m.AuditLogsView };
});
const UsersView = lazy(async () => {
  const m = await import('@/features/users/UsersView');
  return { default: m.UsersView };
});
const WarehousesAndPortsView = lazy(async () => {
  const m = await import('@/features/warehouses-ports/WarehousesAndPortsView');
  return { default: m.WarehousesAndPortsView };
});

function OverviewPage() {
  const navigate = useNavigate();
  const {
    isAuthenticated,
    isCustomsAgent,
    warehousesIsError,
    refetchWarehouses,
    selectedWarehouseId,
  } = useAppShell();

  const overviewSummary = useQuery({
    queryKey: ['overview', 'summary'],
    queryFn: ({ signal }) => apiClient.get<OverviewSummaryContract>('/overview/summary', signal),
    enabled: isAuthenticated && !isCustomsAgent,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  if (isCustomsAgent) {
    return <Navigate to="/expedientes" replace />;
  }

  const inYardCount = overviewSummary.data?.inYardContainers ?? 0;
  const activeHaulagesCount = overviewSummary.data?.activeHaulages ?? 0;
  const openExpedientesCount = overviewSummary.data?.openExpedientes ?? 0;
  const pendingPreliquidationsCount = overviewSummary.data?.pendingPreliquidations ?? 0;

  return (
    <div className="flex flex-col gap-4">
      {(overviewSummary.isError || warehousesIsError) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-ctrl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
        >
          <span>
            No se pudieron cargar algunos indicadores del panel. Los valores mostrados pueden estar
            incompletos.
          </span>
          <button
            type="button"
            onClick={() => {
              void overviewSummary.refetch();
              refetchWarehouses();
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
            loading: overviewSummary.isLoading,
          },
          {
            id: 'containers',
            label: 'Contenedores en Patio',
            icon: Container,
            value: formatInt(inYardCount),
            caption: 'Inventario físico actual',
            loading: overviewSummary.isLoading,
          },
          {
            id: 'haulages',
            label: 'Acarreos en Curso',
            icon: Truck,
            value: formatInt(activeHaulagesCount),
            caption: 'Unidades en tránsito',
            loading: overviewSummary.isLoading,
          },
          {
            id: 'billing',
            label: 'Preliquidaciones Pendientes',
            icon: ReceiptText,
            value: formatInt(pendingPreliquidationsCount),
            caption: 'Por registrar pago',
            loading: overviewSummary.isLoading,
          },
        ]}
      />

      <TodayPositioningsPanel
        isAuthenticated={isAuthenticated}
        warehouseId={selectedWarehouseId !== '' ? selectedWarehouseId : undefined}
        onOpenPositioning={() => {
          void navigate({ to: '/posicionamiento' });
        }}
      />
    </div>
  );
}

function ExpedientesPage() {
  const { isAuthenticated, isCustomsAgent, isYardStaff, warehouses, defaultWarehouseId } =
    useAppShell();
  if (isYardStaff) {
    return <Navigate to="/" replace />;
  }
  return (
    <ExpedientesView
      isAuthenticated={isAuthenticated}
      isCustomsAgent={isCustomsAgent}
      warehouses={warehouses}
      defaultWarehouseId={defaultWarehouseId}
    />
  );
}

function ContainersPage() {
  const { isAuthenticated, isCustomsAgent, isYardStaff } = useAppShell();
  return (
    <ContainersView
      isAuthenticated={isAuthenticated}
      isCustomsAgent={isCustomsAgent}
      canAdminContainers={!isCustomsAgent && !isYardStaff}
    />
  );
}

function HaulagesPage() {
  const { isAuthenticated, isCustomsAgent } = useAppShell();
  if (isCustomsAgent) {
    return <Navigate to="/expedientes" replace />;
  }
  return <HaulagesView isAuthenticated={isAuthenticated} />;
}

function CustomsChannelPage() {
  const { isAuthenticated, isCustomsAgent, isYardStaff } = useAppShell();
  if (isCustomsAgent) {
    return <Navigate to="/expedientes" replace />;
  }
  if (isYardStaff) {
    return <Navigate to="/" replace />;
  }
  return <CustomsChannelView isAuthenticated={isAuthenticated} />;
}

function YardServicesPage() {
  const navigate = useNavigate();
  const { isAuthenticated, isCustomsAgent, defaultWarehouseId, canManageAdminViews } =
    useAppShell();
  if (isCustomsAgent) {
    return <Navigate to="/expedientes" replace />;
  }
  return (
    <YardServicesView
      isAuthenticated={isAuthenticated}
      defaultWarehouseId={defaultWarehouseId}
      canManageCatalog={canManageAdminViews}
      onOpenCatalogAdmin={() => {
        void navigate({ to: '/catalogo-servicios' });
      }}
    />
  );
}

function PrivateServicesCatalogPage() {
  const { isAuthenticated, canManageAdminViews, warehouses, defaultWarehouseId } = useAppShell();
  if (!canManageAdminViews) {
    return <Navigate to="/" replace />;
  }
  return (
    <PrivateServicesCatalogView
      isAuthenticated={isAuthenticated}
      warehouses={warehouses}
      defaultWarehouseId={defaultWarehouseId}
    />
  );
}

function BillingProjectionPage() {
  const { isAuthenticated, isCustomsAgent, isYardStaff, canManageAdminViews } = useAppShell();
  if (isYardStaff) {
    return <Navigate to="/" replace />;
  }
  return (
    <BillingProjectionView
      isAuthenticated={isAuthenticated}
      isCustomsAgent={isCustomsAgent}
      canManageAdminViews={canManageAdminViews}
    />
  );
}

function UsersPage() {
  const { isAuthenticated, canManageAdminViews } = useAppShell();
  if (!canManageAdminViews) {
    return <Navigate to="/" replace />;
  }
  return <UsersView isAuthenticated={isAuthenticated} />;
}

function WarehousesAndPortsPage() {
  const { isAuthenticated, canManageAdminViews } = useAppShell();
  if (!canManageAdminViews) {
    return <Navigate to="/" replace />;
  }
  return <WarehousesAndPortsView isAuthenticated={isAuthenticated} />;
}

function AuditLogsPage() {
  const { isAuthenticated, canManageAdminViews } = useAppShell();
  if (!canManageAdminViews) {
    return <Navigate to="/" replace />;
  }
  return <AuditLogsView isAuthenticated={isAuthenticated} />;
}

const rootRoute = createRootRoute({
  component: App,
  notFoundComponent: () => <Navigate to="/" replace />,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: OverviewPage,
});

const expedientesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/expedientes',
  component: ExpedientesPage,
});

const containersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/contenedores',
  component: ContainersPage,
});

const haulagesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/acarreos',
  component: HaulagesPage,
});

const customsChannelRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/posicionamiento',
  component: CustomsChannelPage,
});

const yardServicesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/servicios-patio',
  component: YardServicesPage,
});

const privateServicesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/catalogo-servicios',
  component: PrivateServicesCatalogPage,
});

const billingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/preliquidaciones',
  component: BillingProjectionPage,
});

const usersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/usuarios',
  component: UsersPage,
});

const warehousesPortsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sedes-puertos',
  component: WarehousesAndPortsPage,
});

const auditLogsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/auditoria',
  component: AuditLogsPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  expedientesRoute,
  containersRoute,
  haulagesRoute,
  customsChannelRoute,
  yardServicesRoute,
  privateServicesRoute,
  billingRoute,
  usersRoute,
  warehousesPortsRoute,
  auditLogsRoute,
]);

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
