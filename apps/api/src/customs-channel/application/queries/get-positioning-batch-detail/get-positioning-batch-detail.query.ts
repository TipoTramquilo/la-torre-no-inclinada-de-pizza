import type { IQuery } from '@core/application/cqrs/query.interface';

export class GetPositioningBatchDetailQuery implements IQuery {
  public readonly batchId: string;

  public constructor(batchId: string) {
    this.batchId = batchId;
    Object.freeze(this);
  }
}
