import type { IQuery } from '@core/application/cqrs/query.interface';

export interface ListPositioningBatchesProps {
  warehouseId?: string;
  scheduledFor?: string;
  limit?: number;
  cursor?: string;
}

export class ListPositioningBatchesQuery implements IQuery {
  public readonly warehouseId?: string;
  public readonly scheduledFor?: string;
  public readonly limit: number;
  public readonly cursor?: string;

  public constructor(props: ListPositioningBatchesProps = {}) {
    this.warehouseId = props.warehouseId;
    this.scheduledFor = props.scheduledFor;
    this.limit = props.limit ?? 20;
    this.cursor = props.cursor;
    Object.freeze(this);
  }
}
