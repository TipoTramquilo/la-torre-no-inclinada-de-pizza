import type { IQuery } from '@core/application/cqrs/query.interface';

export class GetExpedienteByIdQuery implements IQuery {
  public readonly expedienteId: string;

  public constructor(expedienteId: string) {
    this.expedienteId = expedienteId;
    Object.freeze(this);
  }
}
