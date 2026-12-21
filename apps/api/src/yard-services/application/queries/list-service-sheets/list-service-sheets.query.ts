import type { IQuery } from '@core/application/cqrs/query.interface';
import type { ServiceSheetStatus } from '@almacen/contracts';

export interface ListServiceSheetsProps {
  warehouseId?: string;
  status?: ServiceSheetStatus;
  sortOrder?: 'desc' | 'asc';
  search?: string;
  limit?: number;
  cursor?: string;
}

export class ListServiceSheetsQuery implements IQuery {
  public readonly warehouseId?: string;
  public readonly status?: ServiceSheetStatus;
  public readonly sortOrder: 'desc' | 'asc';
  public readonly search?: string;
  public readonly limit: number;
  public readonly cursor?: string;

  public constructor(props: ListServiceSheetsProps = {}) {
    this.warehouseId = props.warehouseId;
    this.status = props.status;
    this.sortOrder = props.sortOrder ?? 'desc';
    const trimmed = props.search?.trim();
    this.search = trimmed && trimmed.length > 0 ? trimmed : undefined;
    this.limit = props.limit ?? 20;
    this.cursor = props.cursor;
    Object.freeze(this);
  }
}
