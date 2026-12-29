import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type {
  CargoType,
  ConsolidatedContainerItemContract,
  EntryModality,
  ExpedienteStatus,
} from '@almacen/contracts';

export interface HouseBlRecord {
  id: string;
  expedienteId: string;
  houseBlNumber: string;
  consigneeName: string;
  description: string | null;
  createdAt: Date;
}

export interface ExpedienteRecord {
  id: string;
  warehouseId: string;
  correlative: string;
  masterBl: string;
  vesselName: string;
  voyageNumber: string;
  shippingLine: string;
  entryModality: EntryModality | null;
  cargoType: CargoType;
  customsAgentId: string | null;
  consigneeName: string;
  seniatRequestNumber: string | null;
  status: ExpedienteStatus;
  houseBlsCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateExpedienteRecord {
  id: string;
  warehouseId: string;
  masterBl: string;
  vesselName: string;
  voyageNumber: string;
  shippingLine: string;
  entryModality: EntryModality | null;
  cargoType: CargoType;
  customsAgentId: string | null;
  consigneeName: string;
}

export interface CreateHouseBlRecord {
  id: string;
  expedienteId: string;
  houseBlNumber: string;
  consigneeName: string;
  description: string | null;
}

export interface ListExpedientesFilter {
  warehouseId?: string;
  customsAgentId?: string;
  status?: ExpedienteStatus;
  sortOrder?: 'desc' | 'asc';
  search?: string;
  cursor?: string;
  limit: number;
}

export interface ExpedientesPageRecord {
  items: ExpedienteRecord[];
  nextCursor: string | null;
  hasMore: boolean;
  summary: {
    total: number;
    open: number;
    seniatSubmitted: number;
    consolidated: number;
  } | null;
}

export interface ConsolidatedRequestGroup {
  vesselName: string;
  voyageNumber: string;
  shippingLine: string;
  expedientesCount: number;
  containersCount: number;
}

export interface IExpedienteRepository {
  create(record: CreateExpedienteRecord): Promise<Either<ErrorData, ExpedienteRecord>>;
  findById(id: string): Promise<Either<ErrorData, ExpedienteRecord | undefined>>;
  findAll(filter: ListExpedientesFilter): Promise<Either<ErrorData, ExpedientesPageRecord>>;
  findHouseBlsByExpedienteId(expedienteId: string): Promise<Either<ErrorData, HouseBlRecord[]>>;
  attachHouseBl(record: CreateHouseBlRecord): Promise<Either<ErrorData, HouseBlRecord>>;
  updateSeniatRequest(
    expedienteId: string,
    seniatRequestNumber: string,
  ): Promise<Either<ErrorData, ExpedienteRecord>>;
  updateBatchSeniatRequest(input: {
    warehouseId?: string;
    vesselName: string;
    voyageNumber: string;
    seniatRequestNumber: string;
  }): Promise<Either<ErrorData, number>>;
  updateEntryModality(
    expedienteId: string,
    entryModality: EntryModality,
  ): Promise<Either<ErrorData, ExpedienteRecord | undefined>>;
  findConsolidatedGroups(
    warehouseId?: string,
  ): Promise<Either<ErrorData, ConsolidatedRequestGroup[]>>;
  findConsolidatedContainers(filter: {
    warehouseId?: string;
    vesselName: string;
    voyageNumber: string;
  }): Promise<Either<ErrorData, ConsolidatedContainerItemContract[]>>;
}
