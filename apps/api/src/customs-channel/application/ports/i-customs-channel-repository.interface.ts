import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type {
  ContainerStatus,
  CustomsChannel,
  PositioningBatchesPageSummaryContract,
  PositioningItemContract,
} from '@almacen/contracts';

export interface ContainerChannelState {
  id: string;
  siglas: string;
  status: ContainerStatus;
  customsChannel: CustomsChannel | null;
  updatedAt: Date;
}

export interface PositioningBatchRecord {
  id: string;
  warehouseId: string;
  scheduledFor: string;
  sourceFileName: string | null;
  totalRequested: number;
  matchedInYard: number;
  notInYard: number;
  createdAt: Date;
}

export interface CreatePositioningBatchInput {
  batchId: string;
  warehouseId: string;
  scheduledFor: string;
  sourceFileName: string | null;
  items: ReadonlyArray<{ id: string; siglas: string }>;
}

export interface ListPositioningBatchesFilter {
  warehouseId?: string;
  scheduledFor?: string;
  limit?: number;
  cursor?: string;
}

export interface PositioningBatchesPageResult {
  items: PositioningBatchRecord[];
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
  summary?: PositioningBatchesPageSummaryContract;
}

export interface PositioningBatchDetailRecord extends PositioningBatchRecord {
  items: PositioningItemContract[];
}

export interface ICustomsChannelRepository {
  findContainerState(
    containerId: string,
  ): Promise<Either<ErrorData, ContainerChannelState | undefined>>;
  assignChannel(
    containerId: string,
    channel: CustomsChannel,
    nextStatus: ContainerStatus,
  ): Promise<Either<ErrorData, ContainerChannelState>>;
  createPositioningBatch(
    input: CreatePositioningBatchInput,
  ): Promise<Either<ErrorData, PositioningBatchRecord>>;
  listPositioningBatches(
    filter: ListPositioningBatchesFilter,
  ): Promise<Either<ErrorData, PositioningBatchesPageResult>>;
  findPositioningBatchDetail(
    batchId: string,
  ): Promise<Either<ErrorData, PositioningBatchDetailRecord | undefined>>;
}
