export const CARRIER_TYPES = ['OWN', 'THIRD_PARTY'] as const;
export type CarrierType = (typeof CARRIER_TYPES)[number];

export const HAULAGE_STATUSES = [
  'SCHEDULED',
  'DEPARTED',
  'LOADED',
  'RETURNING',
  'ARRIVED_AT_YARD',
] as const;

export type HaulageStatus = (typeof HAULAGE_STATUSES)[number];

export const HAULAGE_MILESTONES = ['DEPARTED', 'LOADED', 'RETURNING', 'ARRIVED_AT_YARD'] as const;

export type HaulageMilestone = (typeof HAULAGE_MILESTONES)[number];

export interface HaulageContract {
  id: string;
  warehouseId: string;
  containerId: string;
  containerSiglas: string;
  carrierType: CarrierType;
  carrierName: string;
  truckPlate: string;
  driverName: string;
  agreedCostUsd: number;
  status: HaulageStatus;
  departedAt: string | null;
  loadedAt: string | null;
  returningAt: string | null;
  arrivedAtYardAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HaulagesPageSummaryContract {
  total: number;
  active: number;
  own: number;
  thirdParty: number;
  thirdPartyUsd: number;
}

export interface HaulagesPageContract {
  items: HaulageContract[];
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
  summary?: HaulagesPageSummaryContract;
}
