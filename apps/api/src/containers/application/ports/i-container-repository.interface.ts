import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { ContainerStatus, CustomsChannel } from '@almacen/contracts';

export interface ContainerRecord {
  id: string;
  warehouseId: string;
  expedienteId: string;
  siglas: string;
  expectedSealCode: string;
  physicalSealCode: string | null;
  yardSlot: string | null;
  status: ContainerStatus;
  customsChannel: CustomsChannel | null;
  receivedAt: Date | null;
  siduneaRelocatedAt: Date | null;
  siduneaReference: string | null;
  planilla84Number: string | null;
  exitPassNumber: string | null;
  withdrawnAt: Date | null;
  hasDiscrepancy: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateContainerRecord {
  id: string;
  warehouseId: string;
  expedienteId: string;
  siglas: string;
  expectedSealCode: string;
}

export interface ReceiveContainerInput {
  containerId: string;
  observedSiglas: string;
  observedSealCode: string;
  yardSlot: string;
  discrepancy?: {
    id: string;
    warehouseId: string;
    expectedSiglas: string;
    expectedSealCode: string;
    notes: string | null;
  };
}

export interface ListContainersFilter {
  warehouseId?: string;
  expedienteId?: string;
  customsAgentId?: string;
  status?: ContainerStatus;
  customsChannel?: CustomsChannel | 'NONE';
  sortOrder?: 'desc' | 'asc';
  search?: string;
  cursor?: string;
  limit: number;
}

export interface ContainersPageRecord {
  items: ContainerRecord[];
  nextCursor: string | null;
  hasMore: boolean;
  summary: {
    total: number;
    inYard: number;
    overFreeDays: number;
    withDiscrepancy: number;
  } | null;
}

export interface IContainerRepository {
  create(record: CreateContainerRecord): Promise<Either<ErrorData, ContainerRecord>>;
  findById(id: string): Promise<Either<ErrorData, ContainerRecord | undefined>>;
  findAll(filter: ListContainersFilter): Promise<Either<ErrorData, ContainersPageRecord>>;
  receiveInYard(input: ReceiveContainerInput): Promise<Either<ErrorData, ContainerRecord>>;
  registerSiduneaRelocation(
    containerId: string,
    siduneaReference: string,
  ): Promise<Either<ErrorData, ContainerRecord>>;
  issueExitPass(
    containerId: string,
    planilla84Number: string,
    exitPassNumber: string,
  ): Promise<Either<ErrorData, ContainerRecord>>;
  markOver35DaysAsLegalAbandonment(): Promise<Either<ErrorData, string[]>>;
  reassignExpediente(
    containerId: string,
    targetExpedienteId: string,
  ): Promise<Either<ErrorData, ContainerRecord>>;
}
