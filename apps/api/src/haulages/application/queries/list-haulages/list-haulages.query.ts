import type { IQuery } from '@core/application/cqrs/query.interface';
import type { CarrierType, HaulageStatus } from '@almacen/contracts';

export interface ListHaulagesProps {
  warehouseId?: string;
  carrierType?: CarrierType;
  status?: HaulageStatus;
  date?: string;
  sortOrder?: 'desc' | 'asc';
  search?: string;
  limit?: number;
  cursor?: string;
}

export class ListHaulagesQuery implements IQuery {
  public readonly warehouseId?: string;
  public readonly carrierType?: CarrierType;
  public readonly status?: HaulageStatus;
  public readonly date?: string;
  public readonly sortOrder: 'desc' | 'asc';
  public readonly search?: string;
  public readonly limit: number;
  public readonly cursor?: string;

  public constructor(props: ListHaulagesProps = {}) {
    this.warehouseId = props.warehouseId;
    this.carrierType = props.carrierType;
    this.status = props.status;
    this.date = props.date;
    this.sortOrder = props.sortOrder ?? 'desc';
    const trimmed = props.search?.trim();
    this.search = trimmed && trimmed.length > 0 ? trimmed : undefined;
    this.limit = props.limit ?? 20;
    this.cursor = props.cursor;
    Object.freeze(this);
  }
}
