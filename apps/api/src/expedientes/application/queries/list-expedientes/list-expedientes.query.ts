import type { IQuery } from '@core/application/cqrs/query.interface';
import type { ExpedienteStatus } from '@almacen/contracts';

export interface ListExpedientesProps {
  warehouseId?: string;
  status?: ExpedienteStatus;
  search?: string;
}

export class ListExpedientesQuery implements IQuery {
  public readonly warehouseId?: string;
  public readonly status?: ExpedienteStatus;
  public readonly search?: string;

  public constructor(props: ListExpedientesProps = {}) {
    this.warehouseId = props.warehouseId;
    this.status = props.status;
    const trimmedSearch = props.search?.trim();
    this.search = trimmedSearch && trimmedSearch.length > 0 ? trimmedSearch : undefined;
    Object.freeze(this);
  }
}
