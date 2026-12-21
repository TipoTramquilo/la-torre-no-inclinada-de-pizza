import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type {
  ServiceProviderType,
  ServiceSheetsPageSummaryContract,
  ServiceSheetStatus,
  SignatureRole,
} from '@almacen/contracts';

export interface ServiceSheetRecord {
  id: string;
  warehouseId: string;
  containerId: string;
  containerSiglas: string;
  sheetNumber: string;
  serviceName: string;
  providerType: ServiceProviderType;
  providerName: string;
  quantity: number;
  unitPriceUsd: number;
  status: ServiceSheetStatus;
  signedBySeniatAt: Date | null;
  signedByAgentAt: Date | null;
  signedByYardAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateServiceSheetRecord {
  id: string;
  warehouseId: string;
  containerId: string;
  serviceName: string;
  providerType: ServiceProviderType;
  providerName: string;
  quantity: number;
  unitPriceUsd: number;
}

export interface SealingActRecord {
  id: string;
  warehouseId: string;
  containerId: string;
  previousSealCode: string;
  newSealCode: string;
  reason: string;
  issuedAt: Date;
}

export interface CreateSealingActRecord {
  id: string;
  warehouseId: string;
  containerId: string;
  previousSealCode: string;
  newSealCode: string;
  reason: string;
}

export interface ListServiceSheetsFilter {
  warehouseId?: string;
  status?: ServiceSheetStatus;
  sortOrder?: 'desc' | 'asc';
  search?: string;
  limit?: number;
  cursor?: string;
}

export interface ServiceSheetsPageResult {
  items: ServiceSheetRecord[];
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
  summary?: ServiceSheetsPageSummaryContract;
}

export interface IYardServicesRepository {
  createServiceSheet(
    record: CreateServiceSheetRecord,
  ): Promise<Either<ErrorData, ServiceSheetRecord>>;
  findServiceSheetById(id: string): Promise<Either<ErrorData, ServiceSheetRecord | undefined>>;
  findAllServiceSheets(
    filter: ListServiceSheetsFilter,
  ): Promise<Either<ErrorData, ServiceSheetsPageResult>>;
  signServiceSheet(
    sheetId: string,
    role: SignatureRole,
  ): Promise<Either<ErrorData, ServiceSheetRecord>>;
  createSealingAct(record: CreateSealingActRecord): Promise<Either<ErrorData, SealingActRecord>>;
}
