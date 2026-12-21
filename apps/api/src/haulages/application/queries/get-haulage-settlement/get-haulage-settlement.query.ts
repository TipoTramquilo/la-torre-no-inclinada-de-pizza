import type { IQuery } from '@core/application/cqrs/query.interface';

export interface GetHaulageSettlementProps {
  warehouseId?: string;
  fromDate?: string;
  toDate?: string;
}

export class GetHaulageSettlementQuery implements IQuery {
  public readonly warehouseId?: string;
  public readonly fromDate: string;
  public readonly toDate: string;

  public constructor(props: GetHaulageSettlementProps) {
    const today = new Date();
    const weekAgo = new Date(today.getTime() - 6 * 24 * 60 * 60 * 1000);
    this.warehouseId = props.warehouseId;
    this.fromDate = props.fromDate ?? weekAgo.toISOString().slice(0, 10);
    this.toDate = props.toDate ?? today.toISOString().slice(0, 10);
    Object.freeze(this);
  }
}
