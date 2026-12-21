import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type {
  CarrierType,
  HaulageMilestone,
  HaulageOrigin,
  HaulageSettlementSummaryContract,
  HaulagesPageSummaryContract,
  HaulageStatus,
} from '@almacen/contracts';

export interface HaulageRecord {
  id: string;
  warehouseId: string;
  containerId: string;
  containerSiglas: string;
  carrierType: CarrierType;
  carrierName: string;
  truckPlate: string;
  driverName: string;
  origin: HaulageOrigin;
  scheduledAt: Date;
  agreedCostUsd: number;
  status: HaulageStatus;
  departedAt: Date | null;
  loadedAt: Date | null;
  returningAt: Date | null;
  arrivedAtYardAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateHaulageRecord {
  id: string;
  warehouseId: string;
  containerId: string;
  carrierType: CarrierType;
  carrierName: string;
  truckPlate: string;
  driverName: string;
  origin: HaulageOrigin;
  scheduledAt: Date;
  agreedCostUsd: number;
}

export interface ListHaulagesFilter {
  warehouseId?: string;
  carrierType?: CarrierType;
  status?: HaulageStatus;
  date?: string;
  sortOrder?: 'desc' | 'asc';
  search?: string;
  limit?: number;
  cursor?: string;
}

export interface HaulagesPageResult {
  items: HaulageRecord[];
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
  summary?: HaulagesPageSummaryContract;
}

export interface IHaulageRepository {
  create(record: CreateHaulageRecord): Promise<Either<ErrorData, HaulageRecord>>;
  findById(id: string): Promise<Either<ErrorData, HaulageRecord | undefined>>;
  findAll(filter: ListHaulagesFilter): Promise<Either<ErrorData, HaulagesPageResult>>;
  advanceMilestone(
    haulageId: string,
    milestone: HaulageMilestone,
  ): Promise<Either<ErrorData, HaulageRecord>>;
  getSettlementSummary(
    warehouseId: string | undefined,
    fromDate: string,
    toDate: string,
  ): Promise<Either<ErrorData, HaulageSettlementSummaryContract>>;
}
