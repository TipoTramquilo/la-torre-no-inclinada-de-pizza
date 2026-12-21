import type { PreliquidationContract } from '@almacen/contracts';
import type { PreliquidationRecord } from '../../ports/i-preliquidation-repository.interface';

export type PreliquidationReadModel = PreliquidationContract;
export type GeneratePreliquidationResponse = PreliquidationContract;
export type SettlePreliquidationResponse = PreliquidationContract;

export function toPreliquidationReadModel(record: PreliquidationRecord): PreliquidationReadModel {
  return {
    id: record.id,
    warehouseId: record.warehouseId,
    containerId: record.containerId,
    containerSiglas: record.containerSiglas,
    correlative: record.correlative,
    storageUsd: record.storageUsd,
    extraStorageUsd: record.extraStorageUsd,
    servicesUsd: record.servicesUsd,
    bolipuertosUsd: record.bolipuertosUsd,
    discountUsd: record.discountUsd,
    totalUsd: record.totalUsd,
    exchangeRateBcv: record.exchangeRateBcv,
    exchangeRateDate: record.exchangeRateDate,
    totalVes: record.totalVes,
    status: record.status,
    paymentReference: record.paymentReference,
    settledAt: record.settledAt ? record.settledAt.toISOString() : null,
    cancelledAt: record.cancelledAt ? record.cancelledAt.toISOString() : null,
    cancellationReason: record.cancellationReason,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}
