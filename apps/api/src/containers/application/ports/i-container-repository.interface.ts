import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { ContainerStatus, CustomsChannel } from '@almacen/contracts';

export interface ContainerRecord {
  id: string;
  warehouseId: string;
  expedienteId: string;
  siglas: string;
  merchandiseType: string;
  expectedSealCode: string;
  physicalSealCode: string | null;
  status: ContainerStatus;
  customsChannel: CustomsChannel | null;
  receivedAt: Date | null;
  bolipuertosPaymentRef: string | null;
  bolipuertosPaidAt: Date | null;
  overFreeDaysAlertedAt: Date | null;
  siduneaRelocatedAt: Date | null;
  siduneaReference: string | null;
  siduneaExitPassNumber: string | null;
  planilla84Number: string | null;
  exitPassNumber: string | null;
  withdrawnAt: Date | null;
  cancelledAt: Date | null;
  cancellationReason: string | null;
  hasDiscrepancy: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateContainerRecord {
  id: string;
  warehouseId: string;
  expedienteId: string;
  siglas: string;
  merchandiseType: string;
  expectedSealCode: string;
}

export interface ContainerAccruedChargesData {
  container: ContainerRecord;
  baseStorageUsd: number;
  extraDayUsd: number;
  servicesUsd: number;
  latestPreliquidation: {
    id: string;
    correlative: string;
    status: string;
    storageUsd: number;
    extraStorageUsd: number;
    servicesUsd: number;
    bolipuertosUsd: number;
    discountUsd: number;
    totalUsd: number;
  } | null;
}

export interface ReceiveContainerInput {
  containerId: string;
  observedSiglas: string;
  observedSealCode: string;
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
    legalAbandonment: number;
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
    siduneaExitPassNumber: string,
    exitPassNumber: string,
  ): Promise<Either<ErrorData, ContainerRecord>>;
  hasSettledPreliquidation(containerId: string): Promise<Either<ErrorData, boolean>>;
  confirmBolipuertosPayment(
    containerId: string,
    paymentReference: string,
  ): Promise<Either<ErrorData, ContainerRecord>>;
  withdrawContainer(containerId: string): Promise<Either<ErrorData, ContainerRecord>>;
  cancelContainer(containerId: string, reason: string): Promise<Either<ErrorData, ContainerRecord>>;
  markOver21DaysAlerted(): Promise<Either<ErrorData, string[]>>;
  markOver35DaysAsLegalAbandonment(): Promise<Either<ErrorData, string[]>>;
  reassignExpediente(
    containerId: string,
    targetExpedienteId: string,
  ): Promise<Either<ErrorData, ContainerRecord>>;
  getAccruedChargesData(
    containerId: string,
    customsAgentId?: string,
  ): Promise<Either<ErrorData, ContainerAccruedChargesData | undefined>>;
}
