export const PRELIQUIDATION_STATUSES = ['DRAFT', 'ISSUED', 'SETTLED', 'CANCELLED'] as const;
export type PreliquidationStatus = (typeof PRELIQUIDATION_STATUSES)[number];

/**
 * Preliquidación operativa de cargos de almacén (Bs / USD).
 * No es una factura fiscal ni un asiento contable (RF-26).
 */
export interface PreliquidationContract {
  id: string;
  warehouseId: string;
  containerId: string;
  containerSiglas: string;
  correlative: string;
  storageUsd: number;
  extraStorageUsd: number;
  servicesUsd: number;
  bolipuertosUsd: number;
  discountUsd: number;
  totalUsd: number;
  exchangeRateBcv: number;
  exchangeRateDate: string;
  totalVes: number;
  status: PreliquidationStatus;
  paymentReference: string | null;
  settledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TariffRateContract {
  id: string;
  warehouseId: string;
  code: string;
  name: string;
  priceUsd: number;
  isActive: boolean;
  createdAt: string;
}

/** Balance proyectado operativo (no contable — RF-26). */
export interface ProjectedBalanceContract {
  projectedRevenueUsd: number;
  projectedExpenseUsd: number;
  projectedNetUsd: number;
  exchangeRateBcv: number;
  exchangeRateDate: string;
  projectedNetVes: number;
}
