export const SERVICE_PROVIDER_TYPES = ['OWN', 'THIRD_PARTY'] as const;
export type ServiceProviderType = (typeof SERVICE_PROVIDER_TYPES)[number];

export const SERVICE_SHEET_STATUSES = ['OPEN', 'PARTIALLY_SIGNED', 'SIGNED'] as const;
export type ServiceSheetStatus = (typeof SERVICE_SHEET_STATUSES)[number];

export const SIGNATURE_ROLES = ['SENIAT', 'CUSTOMS_AGENT', 'YARD_SUPERVISOR'] as const;
export type SignatureRole = (typeof SIGNATURE_ROLES)[number];

export interface ServiceSheetItemContract {
  id: string;
  sheetId: string;
  catalogServiceId: string | null;
  serviceName: string;
  providerType: ServiceProviderType;
  providerName: string;
  quantity: number;
  unitPriceUsd: number;
  createdAt: string;
}

export interface ServiceSheetContract {
  id: string;
  warehouseId: string;
  containerId: string;
  containerSiglas: string;
  sheetNumber: string;
  items: ServiceSheetItemContract[];
  totalUsd: number;
  status: ServiceSheetStatus;
  signedBySeniatAt: string | null;
  signedByAgentAt: string | null;
  signedByYardAt: string | null;
  signedAttachmentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceSheetsPageSummaryContract {
  total: number;
  pending: number;
  signed: number;
  totalUsd: number;
}

export interface ServiceSheetsPageContract {
  items: ServiceSheetContract[];
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
  summary?: ServiceSheetsPageSummaryContract;
}

export interface SealingActContract {
  id: string;
  warehouseId: string;
  containerId: string;
  containerSiglas?: string;
  previousSealCode: string;
  newSealCode: string;
  reason: string;
  issuedAt: string;
}

export interface YardServiceCatalogItemContract {
  id: string;
  warehouseId: string;
  code: string;
  name: string;
  providerType: ServiceProviderType;
  defaultProviderName: string;
  priceUsd: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
