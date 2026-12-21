import type { SealingActContract, ServiceSheetContract } from '@almacen/contracts';
import type {
  SealingActRecord,
  ServiceSheetRecord,
} from '../../ports/i-yard-services-repository.interface';

export type ServiceSheetReadModel = ServiceSheetContract;
export type CreateServiceSheetResponse = ServiceSheetContract;
export type SignServiceSheetResponse = ServiceSheetContract;
export type CreateSealingActResponse = SealingActContract;

export function toServiceSheetReadModel(record: ServiceSheetRecord): ServiceSheetReadModel {
  return {
    id: record.id,
    warehouseId: record.warehouseId,
    containerId: record.containerId,
    containerSiglas: record.containerSiglas,
    catalogServiceId: record.catalogServiceId,
    sheetNumber: record.sheetNumber,
    serviceName: record.serviceName,
    providerType: record.providerType,
    providerName: record.providerName,
    quantity: record.quantity,
    unitPriceUsd: record.unitPriceUsd,
    status: record.status,
    signedBySeniatAt: record.signedBySeniatAt ? record.signedBySeniatAt.toISOString() : null,
    signedByAgentAt: record.signedByAgentAt ? record.signedByAgentAt.toISOString() : null,
    signedByYardAt: record.signedByYardAt ? record.signedByYardAt.toISOString() : null,
    signedAttachmentId: record.signedAttachmentId ?? null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export function toSealingActResponse(record: SealingActRecord): CreateSealingActResponse {
  return {
    id: record.id,
    warehouseId: record.warehouseId,
    containerId: record.containerId,
    previousSealCode: record.previousSealCode,
    newSealCode: record.newSealCode,
    reason: record.reason,
    issuedAt: record.issuedAt.toISOString(),
  };
}
