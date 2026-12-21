import type { IQuery } from '@core/application/cqrs/query.interface';

export class GetCurrentUserQuery implements IQuery {
  public readonly userId: string;

  public constructor(userId: string) {
    this.userId = userId;
    Object.freeze(this);
  }
}
