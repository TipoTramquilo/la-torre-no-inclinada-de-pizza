import type { ContainerStatus, CustomsChannel } from './domain-enums';

export interface ReceiptDiscrepancyContract {
  id: string;
  containerId: string;
  expectedSiglas: string;
  observedSiglas: string;
  expectedSealCode: string;
  observedSealCode: string;
  notes: string | null;
  createdAt: string;
}

export interface ContainerContract {
  id: string;
  warehouseId: string;
  expedienteId: string;
  siglas: string;
  merchandiseType: string;
  expectedSealCode: string;
  physicalSealCode: string | null;
  status: ContainerStatus;
  customsChannel: CustomsChannel | null;
  receivedAt: string | null;
  bolipuertosPaymentRef: string | null;
  bolipuertosPaidAt: string | null;
  overFreeDaysAlertedAt: string | null;
  siduneaRelocatedAt: string | null;
  siduneaReference: string | null;
  siduneaExitPassNumber: string | null;
  exitPassNumber: string | null;
  planilla84Number: string | null;
  withdrawnAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  daysInYard: number;
  isOverFreeDays: boolean;
  hasDiscrepancy: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ContainerAccruedChargesContract {
  containerId: string;
  siglas: string;
  status: ContainerStatus;
  daysInYard: number;
  extraDays: number;
  storageUsd: number;
  extraStorageUsd: number;
  servicesUsd: number;
  bolipuertosUsd: number;
  discountUsd: number;
  totalUsd: number;
  exchangeRateBcv: number;
  exchangeRateDate: string;
  totalVes: number;
  preliquidationId: string | null;
  preliquidationCorrelative: string | null;
  preliquidationStatus: string | null;
}

export interface ContainersPageSummaryContract {
  total: number;
  inYard: number;
  overFreeDays: number;
  legalAbandonment: number;
  withDiscrepancy: number;
}

export interface ContainersPageContract {
  items: ContainerContract[];
  nextCursor: string | null;
  hasMore: boolean;
  summary: ContainersPageSummaryContract | null;
}
