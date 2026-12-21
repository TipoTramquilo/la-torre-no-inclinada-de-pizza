import type { IQuery } from '@core/application/cqrs/query.interface';
import type { PreliquidationStatus } from '@almacen/contracts';

export interface ListPreliquidationsProps {
  warehouseId?: string;
  status?: PreliquidationStatus;
  search?: string;
}

export class ListPreliquidationsQuery implements IQuery {
  public readonly warehouseId?: string;
  public readonly status?: PreliquidationStatus;
  public readonly search?: string;

  public constructor(props: ListPreliquidationsProps = {}) {
    this.warehouseId = props.warehouseId;
    this.status = props.status;
    const trimmed = props.search?.trim();
    this.search = trimmed && trimmed.length > 0 ? trimmed : undefined;
    Object.freeze(this);
  }
}
