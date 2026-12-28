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
    sheetNumber: record.sheetNumber,
    items: record.items.map((item) => ({
      id: item.id,
      sheetId: item.sheetId,
      catalogServiceId: item.catalogServiceId,
      serviceName: item.serviceName,
      providerType: item.providerType,
      providerName: item.providerName,
      quantity: item.quantity,
      unitPriceUsd: item.unitPriceUsd,
      createdAt: item.createdAt.toISOString(),
    })),
    totalUsd: record.totalUsd,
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
