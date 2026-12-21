import type { IQuery } from '@core/application/cqrs/query.interface';

export interface ListConsolidatedContainersProps {
  warehouseId?: string;
  vesselName: string;
  voyageNumber: string;
}

export class ListConsolidatedContainersQuery implements IQuery {
  public readonly warehouseId?: string;
  public readonly vesselName: string;
  public readonly voyageNumber: string;

  public constructor(props: ListConsolidatedContainersProps) {
    this.warehouseId = props.warehouseId;
    this.vesselName = props.vesselName.trim();
    this.voyageNumber = props.voyageNumber.trim();
    Object.freeze(this);
  }
}
