import type { ICommand } from '@core/application/cqrs/command.interface';

export interface CreateServiceSheetProps {
  warehouseId: string;
  containerId: string;
  catalogServiceId: string;
  quantity: number;
}

export class CreateServiceSheetCommand implements ICommand {
  public readonly warehouseId: string;
  public readonly containerId: string;
  public readonly catalogServiceId: string;
  public readonly quantity: number;

  public constructor(props: CreateServiceSheetProps) {
    this.warehouseId = props.warehouseId;
    this.containerId = props.containerId;
    this.catalogServiceId = props.catalogServiceId;
    this.quantity = props.quantity;
    Object.freeze(this);
  }
}
