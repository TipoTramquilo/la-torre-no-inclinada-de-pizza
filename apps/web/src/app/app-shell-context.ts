import { createContext, useContext } from 'react';
import type { WarehouseContract } from '@almacen/contracts';

export interface AppShellContextValue {
  isAuthenticated: boolean;
  isCustomsAgent: boolean;
  isYardStaff: boolean;
  canManageAdminViews: boolean;
  warehouses: WarehouseContract[];
  warehousesIsError: boolean;
  refetchWarehouses: () => void;
  selectedWarehouseId: string;
  defaultWarehouseId: string;
}

export const AppShellContext = createContext<AppShellContextValue | null>(null);

export function useAppShell(): AppShellContextValue {
  const ctx = useContext(AppShellContext);
  if (!ctx) {
    throw new Error('useAppShell must be used inside AppShellContext.Provider');
  }
  return ctx;
}
