import type { ICommand } from '@core/application/cqrs/command.interface';

export interface UpdateWarehouseProps {
  warehouseId: string;
  code?: string;
  name?: string;
  isActive?: boolean;
}

export class UpdateWarehouseCommand implements ICommand {
  public readonly warehouseId: string;
  public readonly code?: string;
  public readonly name?: string;
  public readonly isActive?: boolean;

  public constructor(props: UpdateWarehouseProps) {
    this.warehouseId = props.warehouseId;
    this.code = props.code;
    this.name = props.name;
    this.isActive = props.isActive;
    Object.freeze(this);
  }
}
