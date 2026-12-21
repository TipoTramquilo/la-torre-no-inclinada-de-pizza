import type { IQuery } from '@core/application/cqrs/query.interface';
import type { PreliquidationStatus } from '@almacen/contracts';

export interface ListPreliquidationsProps {
  warehouseId?: string;
  status?: PreliquidationStatus;
  sortOrder?: 'desc' | 'asc';
  search?: string;
  cursor?: string;
  limit?: number;
}

export class ListPreliquidationsQuery implements IQuery {
  public readonly warehouseId?: string;
  public readonly status?: PreliquidationStatus;
  public readonly sortOrder: 'desc' | 'asc';
  public readonly search?: string;
  public readonly cursor?: string;
  public readonly limit: number;

  public constructor(props: ListPreliquidationsProps = {}) {
    this.warehouseId = props.warehouseId;
    this.status = props.status;
    this.sortOrder = props.sortOrder ?? 'desc';
    const trimmed = props.search?.trim();
    this.search = trimmed && trimmed.length > 0 ? trimmed : undefined;
    this.cursor = props.cursor;
    this.limit = props.limit ?? 20;
    Object.freeze(this);
  }
}
