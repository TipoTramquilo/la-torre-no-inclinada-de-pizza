import type { IQuery } from '@core/application/cqrs/query.interface';
import type { ServiceSheetStatus } from '@almacen/contracts';

export interface ListServiceSheetsProps {
  warehouseId?: string;
  status?: ServiceSheetStatus;
  search?: string;
  limit?: number;
  cursor?: string;
}

export class ListServiceSheetsQuery implements IQuery {
  public readonly warehouseId?: string;
  public readonly status?: ServiceSheetStatus;
  public readonly search?: string;
  public readonly limit: number;
  public readonly cursor?: string;

  public constructor(props: ListServiceSheetsProps = {}) {
    this.warehouseId = props.warehouseId;
    this.status = props.status;
    const trimmed = props.search?.trim();
    this.search = trimmed && trimmed.length > 0 ? trimmed : undefined;
    this.limit = props.limit ?? 20;
    this.cursor = props.cursor;
    Object.freeze(this);
  }
}
