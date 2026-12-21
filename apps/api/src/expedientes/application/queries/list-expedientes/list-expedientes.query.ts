import type { IQuery } from '@core/application/cqrs/query.interface';
import type { ExpedienteStatus } from '@almacen/contracts';

export interface ListExpedientesProps {
  warehouseId?: string;
  status?: ExpedienteStatus;
  sortOrder?: 'desc' | 'asc';
  search?: string;
  cursor?: string;
  limit?: number;
}

export class ListExpedientesQuery implements IQuery {
  public readonly warehouseId?: string;
  public readonly status?: ExpedienteStatus;
  public readonly sortOrder: 'desc' | 'asc';
  public readonly search?: string;
  public readonly cursor?: string;
  public readonly limit: number;

  public constructor(props: ListExpedientesProps = {}) {
    this.warehouseId = props.warehouseId;
    this.status = props.status;
    this.sortOrder = props.sortOrder ?? 'desc';
    const trimmedSearch = props.search?.trim();
    this.search = trimmedSearch && trimmedSearch.length > 0 ? trimmedSearch : undefined;
    this.cursor = props.cursor;
    this.limit = props.limit ?? 20;
    Object.freeze(this);
  }
}
