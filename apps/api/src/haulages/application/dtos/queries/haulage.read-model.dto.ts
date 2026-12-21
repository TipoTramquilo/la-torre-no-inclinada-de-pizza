import type { HaulageContract } from '@almacen/contracts';
import type { HaulageRecord } from '../../ports/i-haulage-repository.interface';

export type HaulageReadModel = HaulageContract;
export type CreateHaulageResponse = HaulageContract;
export type AdvanceHaulageMilestoneResponse = HaulageContract;

export function toHaulageReadModel(record: HaulageRecord): HaulageReadModel {
  return {
    id: record.id,
    warehouseId: record.warehouseId,
    containerId: record.containerId,
    containerSiglas: record.containerSiglas,
    carrierType: record.carrierType,
    carrierName: record.carrierName,
    truckPlate: record.truckPlate,
    driverName: record.driverName,
    origin: record.origin,
    scheduledAt: record.scheduledAt.toISOString(),
    agreedCostUsd: record.agreedCostUsd,
    status: record.status,
    departedAt: record.departedAt ? record.departedAt.toISOString() : null,
    loadedAt: record.loadedAt ? record.loadedAt.toISOString() : null,
    returningAt: record.returningAt ? record.returningAt.toISOString() : null,
    arrivedAtYardAt: record.arrivedAtYardAt ? record.arrivedAtYardAt.toISOString() : null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}
