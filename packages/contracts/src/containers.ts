import type { ContainerStatus, CustomsChannel } from './domain-enums';

export const CONTAINER_SIZES = ['20FT', '40FT', '40HC', 'REEFER_40'] as const;
export type ContainerSize = (typeof CONTAINER_SIZES)[number];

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
  size: ContainerSize;
  expectedSealCode: string;
  physicalSealCode: string | null;
  yardSlot: string | null;
  status: ContainerStatus;
  customsChannel: CustomsChannel | null;
  receivedAt: string | null;
  siduneaRelocatedAt: string | null;
  siduneaReference: string | null;
  exitPassNumber: string | null;
  planilla84Number: string | null;
  withdrawnAt: string | null;
  daysInYard: number;
  isOverFreeDays: boolean;
  hasDiscrepancy: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ContainersPageSummaryContract {
  total: number;
  inYard: number;
  overFreeDays: number;
  withDiscrepancy: number;
}

export interface ContainersPageContract {
  items: ContainerContract[];
  nextCursor: string | null;
  hasMore: boolean;
  summary: ContainersPageSummaryContract | null;
}
