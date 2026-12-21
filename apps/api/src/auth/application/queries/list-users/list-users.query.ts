import type { IQuery } from '@core/application/cqrs/query.interface';

export class ListUsersQuery implements IQuery {
  public constructor() {
    Object.freeze(this);
  }
}
