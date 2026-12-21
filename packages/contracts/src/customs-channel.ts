import type { CustomsChannel } from './domain-enums';

export const POSITIONING_ITEM_STATUSES = ['MATCHED_IN_YARD', 'NOT_IN_YARD'] as const;
export type PositioningItemStatus = (typeof POSITIONING_ITEM_STATUSES)[number];

export interface AssignCustomsChannelResultContract {
  containerId: string;
  siglas: string;
  customsChannel: CustomsChannel;
  status: string;
  updatedAt: string;
}

export interface PositioningItemContract {
  id: string;
  siglas: string;
  containerId: string | null;
  matchStatus: PositioningItemStatus;
}

export interface PositioningBatchContract {
  id: string;
  warehouseId: string;
  scheduledFor: string;
  sourceFileName: string | null;
  totalRequested: number;
  matchedInYard: number;
  notInYard: number;
  createdAt: string;
}

export interface PositioningBatchDetailContract extends PositioningBatchContract {
  items: PositioningItemContract[];
}

export interface PositioningBatchesPageSummaryContract {
  totalBatches: number;
  totalMatched: number;
  totalNotInYard: number;
}

export interface PositioningBatchesPageContract {
  items: PositioningBatchContract[];
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
  summary?: PositioningBatchesPageSummaryContract;
}

export interface ImportPositioningFileResultContract {
  batch: PositioningBatchContract;
  extractedSiglas: string[];
  unprocessableWarnings: string[];
}
