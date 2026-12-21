import type { IQuery } from '@core/application/cqrs/query.interface';

export class GetContainerAccruedChargesQuery implements IQuery {
  public readonly containerId: string;

  public constructor(containerId: string) {
    this.containerId = containerId;
    Object.freeze(this);
  }
}
