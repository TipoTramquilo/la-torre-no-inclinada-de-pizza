import type { IQuery } from '@core/application/cqrs/query.interface';

export class ListSealingActsQuery implements IQuery {
  public readonly warehouseId?: string;

  public constructor(warehouseId?: string) {
    this.warehouseId = warehouseId;
    Object.freeze(this);
  }
}
