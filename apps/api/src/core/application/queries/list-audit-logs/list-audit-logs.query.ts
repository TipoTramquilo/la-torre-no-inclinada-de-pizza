import type { IQuery } from '@core/application/cqrs/query.interface';

export interface ListAuditLogsProps {
  warehouseId?: string;
  resourceType?: string;
  action?: string;
  limit?: number;
  cursor?: string;
}

export class ListAuditLogsQuery implements IQuery {
  public readonly warehouseId?: string;
  public readonly resourceType?: string;
  public readonly action?: string;
  public readonly limit: number;
  public readonly cursor?: string;

  public constructor(props: ListAuditLogsProps = {}) {
    this.warehouseId = props.warehouseId;
    const rt = props.resourceType?.trim();
    const act = props.action?.trim();
    this.resourceType = rt && rt.length > 0 ? rt : undefined;
    this.action = act && act.length > 0 ? act : undefined;
    this.limit = props.limit ?? 20;
    this.cursor = props.cursor;
    Object.freeze(this);
  }
}
