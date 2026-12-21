import type { IQuery } from '@core/application/cqrs/query.interface';

export class ListPortsQuery implements IQuery {
  public constructor() {
    Object.freeze(this);
  }
}
