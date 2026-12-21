import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { ContainerStatus, CustomsChannel } from '@almacen/contracts';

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

export interface ICustomsChannelRepository {
  findContainerState(containerId: string): Promise<Either<ErrorData, ContainerChannelState | undefined>>;
  assignChannel(
    containerId: string,
    channel: CustomsChannel,
    nextStatus: ContainerStatus,
  ): Promise<Either<ErrorData, ContainerChannelState>>;
  createPositioningBatch(
    input: CreatePositioningBatchInput,
  ): Promise<Either<ErrorData, PositioningBatchRecord>>;
  listPositioningBatches(warehouseId?: string): Promise<Either<ErrorData, PositioningBatchRecord[]>>;
}
