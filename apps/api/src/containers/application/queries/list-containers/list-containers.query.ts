import type { IQuery } from '@core/application/cqrs/query.interface';
import type { ContainerStatus } from '@almacen/contracts';

export interface ListContainersProps {
  warehouseId?: string;
  expedienteId?: string;
  status?: ContainerStatus;
  search?: string;
  cursor?: string;
  limit?: number;
}

export class ListContainersQuery implements IQuery {
  public readonly warehouseId?: string;
  public readonly expedienteId?: string;
  public readonly status?: ContainerStatus;
  public readonly search?: string;
  public readonly cursor?: string;
  public readonly limit: number;

  public constructor(props: ListContainersProps = {}) {
    this.warehouseId = props.warehouseId;
    this.expedienteId = props.expedienteId;
    this.status = props.status;
    const trimmed = props.search?.trim();
    this.search = trimmed && trimmed.length > 0 ? trimmed : undefined;
    this.cursor = props.cursor;
    this.limit = props.limit ?? 20;
    Object.freeze(this);
  }
}
