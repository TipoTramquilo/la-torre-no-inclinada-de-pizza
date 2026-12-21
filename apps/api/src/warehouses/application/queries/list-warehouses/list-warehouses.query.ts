import type { IQuery } from '@core/application/cqrs/query.interface';

export class ListWarehousesQuery implements IQuery {
  public constructor() {
    Object.freeze(this);
  }
}
