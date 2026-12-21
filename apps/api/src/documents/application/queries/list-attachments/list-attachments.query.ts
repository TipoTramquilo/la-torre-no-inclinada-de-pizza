import type { IQuery } from '@core/application/cqrs/query.interface';

export class ListAttachmentsQuery implements IQuery {
  public readonly expedienteId: string;

  public constructor(expedienteId: string) {
    this.expedienteId = expedienteId;
    Object.freeze(this);
  }
}
