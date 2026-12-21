import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { PreliquidationStatus } from '@almacen/contracts';

export interface PreliquidationRecord {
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
  settledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreatePreliquidationRecord {
  id: string;
  warehouseId: string;
  containerId: string;
  storageUsd: number;
  extraStorageUsd: number;
  servicesUsd: number;
  bolipuertosUsd: number;
  discountUsd: number;
  totalUsd: number;
  exchangeRateBcv: number;
  exchangeRateDate: string;
  totalVes: number;
}

export interface ListPreliquidationsFilter {
  warehouseId?: string;
  customsAgentId?: string;
  status?: PreliquidationStatus;
  sortOrder?: 'desc' | 'asc';
  search?: string;
  cursor?: string;
  limit: number;
}

export interface PreliquidationsPageRecord {
  items: PreliquidationRecord[];
  nextCursor: string | null;
  hasMore: boolean;
  summary: {
    total: number;
    issued: number;
    settled: number;
    totalUsd: number;
  } | null;
}

export interface TariffRateRecord {
  id: string;
  warehouseId: string;
  code: string;
  name: string;
  priceUsd: number;
  isActive: boolean;
  createdAt: Date;
}

export interface CreateTariffRateRecord {
  id: string;
  warehouseId: string;
  code: string;
  name: string;
  priceUsd: number;
}

export interface ProjectedBalanceSummary {
  projectedRevenueUsd: number;
  projectedExpenseUsd: number;
}

export interface IPreliquidationRepository {
  create(record: CreatePreliquidationRecord): Promise<Either<ErrorData, PreliquidationRecord>>;
  findById(id: string): Promise<Either<ErrorData, PreliquidationRecord | undefined>>;
  findAll(filter: ListPreliquidationsFilter): Promise<Either<ErrorData, PreliquidationsPageRecord>>;
  markSettled(
    preliquidationId: string,
    paymentReference: string,
  ): Promise<Either<ErrorData, PreliquidationRecord>>;
  createTariffRate(record: CreateTariffRateRecord): Promise<Either<ErrorData, TariffRateRecord>>;
  listTariffRates(warehouseId?: string): Promise<Either<ErrorData, TariffRateRecord[]>>;
  getProjectedBalanceSummary(
    warehouseId?: string,
  ): Promise<Either<ErrorData, ProjectedBalanceSummary>>;
}
