import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type {
  ContainerStatus,
  PreliquidationStatus,
  ProjectedBreakdownItemContract,
  TariffRateKind,
} from '@almacen/contracts';

export interface PreliquidationRecord {
  id: string;
  warehouseId: string;
  containerId: string;
  containerSiglas: string;
  correlative: string;
  storageUsd: number;
  extraStorageUsd: number;
  servicesUsd: number;
  discountUsd: number;
  totalUsd: number;
  exchangeRateBcv: number;
  exchangeRateDate: string;
  totalVes: number;
  status: PreliquidationStatus;
  paymentReference: string | null;
  settledAt: Date | null;
  cancelledAt: Date | null;
  cancellationReason: string | null;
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
  kind: TariffRateKind;
  priceUsd: number;
  isActive: boolean;
  createdAt: Date;
}

export interface CreateTariffRateRecord {
  id: string;
  warehouseId: string;
  code: string;
  name: string;
  kind: TariffRateKind;
  priceUsd: number;
}

export interface UpdateTariffRateRecord {
  id: string;
  name?: string;
  priceUsd?: number;
  isActive?: boolean;
}

export interface ProjectedBalanceSummary {
  projectedRevenueUsd: number;
  projectedExpenseUsd: number;
  inTransitContainers: number;
  inYardContainers: number;
  preliquidatedContainers: number;
  estimatedTransitAndYardRevenueUsd: number;
  byConsignee: ProjectedBreakdownItemContract[];
  byCustomsAgent: ProjectedBreakdownItemContract[];
  byServiceType: ProjectedBreakdownItemContract[];
}

export interface IPreliquidationRepository {
  create(record: CreatePreliquidationRecord): Promise<Either<ErrorData, PreliquidationRecord>>;
  findContainerStatus(containerId: string): Promise<Either<ErrorData, ContainerStatus | undefined>>;
  findById(id: string): Promise<Either<ErrorData, PreliquidationRecord | undefined>>;
  findAll(filter: ListPreliquidationsFilter): Promise<Either<ErrorData, PreliquidationsPageRecord>>;
  markSettled(
    preliquidationId: string,
    paymentReference: string,
  ): Promise<Either<ErrorData, PreliquidationRecord>>;
  markCancelled(
    preliquidationId: string,
    reason: string,
  ): Promise<Either<ErrorData, PreliquidationRecord>>;
  createTariffRate(record: CreateTariffRateRecord): Promise<Either<ErrorData, TariffRateRecord>>;
  updateTariffRate(
    record: UpdateTariffRateRecord,
  ): Promise<Either<ErrorData, TariffRateRecord | undefined>>;
  findTariffRateById(id: string): Promise<Either<ErrorData, TariffRateRecord | undefined>>;
  softDeleteTariffRate(id: string): Promise<Either<ErrorData, boolean>>;
  listTariffRates(
    warehouseId?: string,
    includeInactive?: boolean,
  ): Promise<Either<ErrorData, TariffRateRecord[]>>;
  getProjectedBalanceSummary(
    warehouseId?: string,
  ): Promise<Either<ErrorData, ProjectedBalanceSummary>>;
}
