import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type {
  ServiceProviderType,
  ServiceSheetsPageSummaryContract,
  ServiceSheetStatus,
  SignatureRole,
} from '@almacen/contracts';

export interface ServiceSheetItemRecord {
  id: string;
  sheetId: string;
  catalogServiceId: string | null;
  serviceName: string;
  providerType: ServiceProviderType;
  providerName: string;
  quantity: number;
  unitPriceUsd: number;
  createdAt: Date;
}

export interface ServiceSheetRecord {
  id: string;
  warehouseId: string;
  containerId: string;
  containerSiglas: string;
  sheetNumber: string;
  items: ServiceSheetItemRecord[];
  totalUsd: number;
  status: ServiceSheetStatus;
  signedBySeniatAt: Date | null;
  signedByAgentAt: Date | null;
  signedByYardAt: Date | null;
  signedAttachmentId?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateServiceSheetRecord {
  id: string;
  itemId: string;
  warehouseId: string;
  containerId: string;
  catalogServiceId: string;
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
  containerSiglas?: string;
  previousSealCode: string;
  newSealCode: string;
  reason: string;
  issuedAt: Date;
}

export interface SyncServiceSheetItemInput {
  itemId: string;
  catalogServiceId: string;
  serviceName: string;
  providerType: ServiceProviderType;
  providerName: string;
  unitPriceUsd: number;
}

export interface SyncServiceSheetRecord {
  id: string;
  warehouseId: string;
  containerId: string;
  items: SyncServiceSheetItemInput[];
}

export interface CreateSealingActRecord {
  id: string;
  warehouseId: string;
  containerId: string;
  previousSealCode: string;
  newSealCode: string;
  reason: string;
}

export interface YardServiceCatalogRecord {
  id: string;
  warehouseId: string;
  code: string;
  name: string;
  providerType: ServiceProviderType;
  defaultProviderName: string;
  priceUsd: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateYardServiceCatalogRecord {
  id: string;
  warehouseId: string;
  code: string;
  name: string;
  providerType: ServiceProviderType;
  defaultProviderName: string;
  priceUsd: number;
}

export interface UpdateYardServiceCatalogRecord {
  id: string;
  code?: string;
  name?: string;
  providerType?: ServiceProviderType;
  defaultProviderName?: string;
  priceUsd?: number;
  isActive?: boolean;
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
  syncServiceSheet(
    record: SyncServiceSheetRecord,
  ): Promise<Either<ErrorData, ServiceSheetRecord | null>>;
  findContainerStatus(containerId: string): Promise<Either<ErrorData, string | undefined>>;
  findServiceSheetById(id: string): Promise<Either<ErrorData, ServiceSheetRecord | undefined>>;
  findAllServiceSheets(
    filter: ListServiceSheetsFilter,
  ): Promise<Either<ErrorData, ServiceSheetsPageResult>>;
  signServiceSheet(
    sheetId: string,
    role: SignatureRole,
  ): Promise<Either<ErrorData, ServiceSheetRecord>>;
  createSealingAct(record: CreateSealingActRecord): Promise<Either<ErrorData, SealingActRecord>>;
  listSealingActs(warehouseId?: string): Promise<Either<ErrorData, SealingActRecord[]>>;
  createCatalogItem(
    record: CreateYardServiceCatalogRecord,
  ): Promise<Either<ErrorData, YardServiceCatalogRecord>>;
  updateCatalogItem(
    record: UpdateYardServiceCatalogRecord,
  ): Promise<Either<ErrorData, YardServiceCatalogRecord | undefined>>;
  softDeleteCatalogItem(id: string): Promise<Either<ErrorData, boolean>>;
  findCatalogItemById(id: string): Promise<Either<ErrorData, YardServiceCatalogRecord | undefined>>;
  listCatalogItems(
    warehouseId?: string,
    includeInactive?: boolean,
  ): Promise<Either<ErrorData, YardServiceCatalogRecord[]>>;
}
