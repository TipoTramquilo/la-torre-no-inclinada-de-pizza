import type { IQuery } from '@core/application/cqrs/query.interface';
import type { CarrierType, HaulageStatus } from '@almacen/contracts';

export interface ListHaulagesProps {
  warehouseId?: string;
  carrierType?: CarrierType;
  status?: HaulageStatus;
  search?: string;
}

export class ListHaulagesQuery implements IQuery {
  public readonly warehouseId?: string;
  public readonly carrierType?: CarrierType;
  public readonly status?: HaulageStatus;
  public readonly search?: string;

  public constructor(props: ListHaulagesProps = {}) {
    this.warehouseId = props.warehouseId;
    this.carrierType = props.carrierType;
    this.status = props.status;
    const trimmed = props.search?.trim();
    this.search = trimmed && trimmed.length > 0 ? trimmed : undefined;
    Object.freeze(this);
  }
}
