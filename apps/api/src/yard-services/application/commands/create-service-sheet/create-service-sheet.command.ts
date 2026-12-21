import type { ICommand } from '@core/application/cqrs/command.interface';
import type { ServiceProviderType } from '@almacen/contracts';

export interface CreateServiceSheetProps {
  warehouseId: string;
  containerId: string;
  serviceName: string;
  providerType: ServiceProviderType;
  providerName: string;
  quantity: number;
  unitPriceUsd: number;
}

export class CreateServiceSheetCommand implements ICommand {
  public readonly warehouseId: string;
  public readonly containerId: string;
  public readonly serviceName: string;
  public readonly providerType: ServiceProviderType;
  public readonly providerName: string;
  public readonly quantity: number;
  public readonly unitPriceUsd: number;

  public constructor(props: CreateServiceSheetProps) {
    this.warehouseId = props.warehouseId;
    this.containerId = props.containerId;
    this.serviceName = props.serviceName.trim();
    this.providerType = props.providerType;
    this.providerName = props.providerName.trim();
    this.quantity = props.quantity;
    this.unitPriceUsd = props.unitPriceUsd;
    Object.freeze(this);
  }
}
