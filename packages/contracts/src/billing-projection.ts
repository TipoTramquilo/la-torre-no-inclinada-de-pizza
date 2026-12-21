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
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PreliquidationsPageSummaryContract {
  total: number;
  issued: number;
  settled: number;
  totalUsd: number;
}

export interface PreliquidationsPageContract {
  items: PreliquidationContract[];
  nextCursor: string | null;
  hasMore: boolean;
  summary: PreliquidationsPageSummaryContract | null;
}

export interface TariffRateContract {
  id: string;
  warehouseId: string;
  code: string;
  name: string;
  priceUsd: number;
  priceVes?: number;
  isActive: boolean;
  createdAt: string;
}

export interface ProjectedBreakdownItemContract {
  label: string;
  containersCount: number;
  projectedRevenueUsd: number;
  projectedExpenseUsd: number;
  projectedNetUsd: number;
}

/** Balance proyectado operativo (no contable — RF-26). */
export interface ProjectedBalanceContract {
  projectedRevenueUsd: number;
  projectedExpenseUsd: number;
  projectedNetUsd: number;
  exchangeRateBcv: number;
  exchangeRateDate: string;
  projectedNetVes: number;
  inTransitContainers: number;
  inYardContainers: number;
  preliquidatedContainers: number;
  estimatedTransitAndYardRevenueUsd: number;
  byConsignee: ProjectedBreakdownItemContract[];
  byCustomsAgent: ProjectedBreakdownItemContract[];
  byServiceType: ProjectedBreakdownItemContract[];
}
