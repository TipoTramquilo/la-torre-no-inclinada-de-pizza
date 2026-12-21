import type { ContainerContract } from '@almacen/contracts';
import type { ContainerRecord } from '../../ports/i-container-repository.interface';

export type ContainerReadModel = ContainerContract;
export type RegisterContainerResponse = ContainerContract;
export type ReceiveContainerInYardResponse = ContainerContract;
export type RegisterSiduneaRelocationResponse = ContainerContract;
export type IssueExitPassResponse = ContainerContract;

const FREE_DAYS_LIMIT = 21;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function toContainerReadModel(record: ContainerRecord): ContainerReadModel {
  let daysInYard = 0;
  if (record.receivedAt) {
    const end = record.withdrawnAt ? record.withdrawnAt.getTime() : Date.now();
    daysInYard = Math.max(0, Math.floor((end - record.receivedAt.getTime()) / MS_PER_DAY));
  }

  return {
    id: record.id,
    warehouseId: record.warehouseId,
    expedienteId: record.expedienteId,
    siglas: record.siglas,
    merchandiseType: record.merchandiseType,
    expectedSealCode: record.expectedSealCode,
    physicalSealCode: record.physicalSealCode,
    status: record.status,
    customsChannel: record.customsChannel,
    receivedAt: record.receivedAt ? record.receivedAt.toISOString() : null,
    bolipuertosPaymentRef: record.bolipuertosPaymentRef,
    bolipuertosPaidAt: record.bolipuertosPaidAt ? record.bolipuertosPaidAt.toISOString() : null,
    overFreeDaysAlertedAt: record.overFreeDaysAlertedAt
      ? record.overFreeDaysAlertedAt.toISOString()
      : null,
    siduneaRelocatedAt: record.siduneaRelocatedAt ? record.siduneaRelocatedAt.toISOString() : null,
    siduneaReference: record.siduneaReference,
    siduneaExitPassNumber: record.siduneaExitPassNumber,
    planilla84Number: record.planilla84Number,
    exitPassNumber: record.exitPassNumber,
    withdrawnAt: record.withdrawnAt ? record.withdrawnAt.toISOString() : null,
    cancelledAt: record.cancelledAt ? record.cancelledAt.toISOString() : null,
    cancellationReason: record.cancellationReason,
    daysInYard,
    isOverFreeDays: daysInYard > FREE_DAYS_LIMIT,
    hasDiscrepancy: record.hasDiscrepancy,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}
